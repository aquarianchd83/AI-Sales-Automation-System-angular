import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';

export const TEXT_SIZE_STEPS = [90, 100, 110, 120, 130];
export const TEXT_SIZE_DEFAULT = 100;
export const TEXT_SIZE_STORAGE_KEY = 'aisaarthi.textSizePercent';

function readSaved(): number {
  try {
    const value = Number(localStorage.getItem(TEXT_SIZE_STORAGE_KEY));
    return TEXT_SIZE_STEPS.includes(value) ? value : TEXT_SIZE_DEFAULT;
  } catch {
    return TEXT_SIZE_DEFAULT;
  }
}

/** Scales the whole page (text and layout) so every screen gets bigger or smaller text. The size is saved in this browser. */
export function applyTextSize(percent: number): void {
  const style = document.documentElement.style as CSSStyleDeclaration & { zoom: string };
  style.zoom = percent === TEXT_SIZE_DEFAULT ? '' : String(percent / 100);
}

/** Called once at start-up (main.ts) so the login page also uses the saved size. */
export function applySavedTextSize(): void {
  applyTextSize(readSaved());
}

@Injectable({ providedIn: 'root' })
export class TextSizeService {
  private readonly subject = new BehaviorSubject<number>(readSaved());
  readonly percent$: Observable<number> = this.subject.asObservable();

  get percent(): number {
    return this.subject.value;
  }

  get canDecrease(): boolean {
    return this.percent > TEXT_SIZE_STEPS[0];
  }

  get canIncrease(): boolean {
    return this.percent < TEXT_SIZE_STEPS[TEXT_SIZE_STEPS.length - 1];
  }

  decrease(): void {
    this.step(-1);
  }

  increase(): void {
    this.step(1);
  }

  reset(): void {
    this.set(TEXT_SIZE_DEFAULT);
  }

  private step(direction: number): void {
    const index = TEXT_SIZE_STEPS.indexOf(this.percent) + direction;
    if (index >= 0 && index < TEXT_SIZE_STEPS.length) {
      this.set(TEXT_SIZE_STEPS[index]);
    }
  }

  private set(percent: number): void {
    this.subject.next(percent);
    applyTextSize(percent);
    try {
      localStorage.setItem(TEXT_SIZE_STORAGE_KEY, String(percent));
    } catch {
      // Storage blocked: the size still applies until the page is closed.
    }
  }
}
