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
}

/** How long a toast stays on screen before it hides itself. */
export const TOAST_AUTO_HIDE_MS = 5000;

/**
 * The two kinds of messages the app shows:
 *
 * - Toast (success / error / toastInfo): the result of an action on a record (add, edit, delete, publish).
 *   Shown top-right and hides itself after 5 seconds. A failure that carries an Error ID stays until the
 *   user presses Dismiss, so the ID can be copied.
 * - Banner (info / warning / bannerError): everything else (hints, status, warnings, "nothing to save").
 *   Shown at the top of the current page by BannerHostComponent until closed or the user leaves the page.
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

  // ---- Toasts: action on a record ----

  success(message: string): void {
    this.pushToast('success', message);
  }

  error(message: string, errorId?: string): void {
    this.pushToast('error', message, errorId);
  }

  /** A neutral outcome of an action on a record (for example "Deleted 2 of 3"). */
  toastInfo(message: string): void {
    this.pushToast('info', message);
  }

  dismiss(id: number): void {
    this.toastsSubject.next(this.toastsSubject.value.filter((t) => t.id !== id));
  }

  // ---- Banners: everything else ----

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

  private pushBanner(kind: BannerKind, message: string): void {
    // Pages without a banner area (for example the sign-in page) still need to show the message.
    if (this.bannerHosts === 0) {
      this.pushToast(kind === 'error' ? 'error' : 'info', message);
      return;
    }
    // The same note shown twice in a row (for example a repeated click) stays a single banner.
    if (this.bannersSubject.value.some((b) => b.kind === kind && b.message === message)) {
      return;
    }
    this.bannersSubject.next([...this.bannersSubject.value, { id: this.nextId++, kind, message }]);
  }
}
