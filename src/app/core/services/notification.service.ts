import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';

export type ToastKind = 'success' | 'error' | 'info';
export type BannerKind = 'info' | 'warning' | 'error';

export interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
  /** Set on an error toast for an unexpected failure: the code the platform team looks up in Error Logs. */
  errorId?: string;
}

export interface Banner {
  id: number;
  kind: BannerKind;
  message: string;
  /** Set on an error banner for an unexpected failure: the code the platform team looks up in Error Logs. */
  errorId?: string;
}

/** How long a toast stays on screen before it hides itself. */
export const TOAST_AUTO_HIDE_MS = 5000;

/**
 * The two kinds of messages the app shows:
 *
 * - Toast (success only): a task finished. Shown top-right and hides itself after 5 seconds.
 * - Banner (everything else: error, warning, info): shown at the top of the current page by BannerHostComponent
 *   until closed or the user leaves the page. An error with an Error ID shows the ID with a Copy button.
 * - Fallback: where nobody could see a banner (no banner area on the page, e.g. sign-in, or a pop-up window is
 *   open on top of the page), the message is shown as a toast instead so it is never lost. An error with an
 *   Error ID stays until Dismiss in that case.
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private nextId = 1;
  private bannerHosts = 0;
  private readonly toastsSubject = new BehaviorSubject<Toast[]>([]);
  private readonly bannersSubject = new BehaviorSubject<Banner[]>([]);

  /** The toasts currently on screen, oldest first. */
  readonly toasts$: Observable<Toast[]> = this.toastsSubject.asObservable();

  /** The banners currently on the page, oldest first. */
  readonly banners$: Observable<Banner[]> = this.bannersSubject.asObservable();

  // ---- Toast: success ----

  success(message: string): void {
    this.pushToast('success', message);
  }

  dismiss(id: number): void {
    this.toastsSubject.next(this.toastsSubject.value.filter((t) => t.id !== id));
  }

  // ---- Banners: everything else ----

  /** A failure (shown in a banner on the page; see the class note for the fallback). */
  error(message: string, errorId?: string): void {
    this.pushBanner('error', message, errorId);
  }

  /** A neutral outcome of an action (for example "Deleted 2 of 3"). */
  toastInfo(message: string): void {
    this.pushBanner('info', message);
  }

  /** A hint or status note shown on the current page. */
  info(message: string): void {
    this.pushBanner('info', message);
  }

  warning(message: string): void {
    this.pushBanner('warning', message);
  }

  /** A problem with the page itself (for example it could not load). */
  bannerError(message: string): void {
    this.pushBanner('error', message);
  }

  dismissBanner(id: number): void {
    this.bannersSubject.next(this.bannersSubject.value.filter((b) => b.id !== id));
  }

  /** Removes every banner; called when the user moves to another page. */
  clearBanners(): void {
    if (this.bannersSubject.value.length > 0) {
      this.bannersSubject.next([]);
    }
  }

  private pushToast(kind: ToastKind, message: string, errorId?: string): void {
    const id = this.nextId++;
    this.toastsSubject.next([...this.toastsSubject.value, { id, kind, message, errorId }]);
    if (!errorId) {
      setTimeout(() => this.dismiss(id), TOAST_AUTO_HIDE_MS);
    }
  }

  /** Called by BannerHostComponent while it is on screen, so banners are only used where someone can see them. */
  registerBannerHost(): () => void {
    this.bannerHosts++;
    return () => {
      this.bannerHosts--;
    };
  }

  private pushBanner(kind: BannerKind, message: string, errorId?: string): void {
    // No banner area on the page (for example sign-in), or a pop-up covers the page: a toast is the only way to be seen.
    if (this.bannerHosts === 0 || this.dialogIsOpen()) {
      this.pushToast(kind === 'error' ? 'error' : 'info', message, errorId);
      return;
    }
    // The same note shown twice in a row (for example a repeated click) stays a single banner.
    if (this.bannersSubject.value.some((b) => b.kind === kind && b.message === message && b.errorId === errorId)) {
      return;
    }
    this.bannersSubject.next([...this.bannersSubject.value, { id: this.nextId++, kind, message, errorId }]);
  }

  private dialogIsOpen(): boolean {
    return typeof document !== 'undefined' && !!document.querySelector('.cdk-overlay-container .mat-mdc-dialog-container');
  }
}
