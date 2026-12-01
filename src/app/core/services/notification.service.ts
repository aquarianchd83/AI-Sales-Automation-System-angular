import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';

export type ToastKind = 'success' | 'error' | 'info';

export interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
  /** Set on an error toast for an unexpected failure: the code the platform team looks up in Error Logs. */
  errorId?: string;
}

/**
 * App-wide toasts, shown top-right by ToastHostComponent. They never auto-hide and never replace each other:
 * each new toast stacks below the ones already showing and stays until the user clicks "Dismiss".
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private nextId = 1;
  private readonly toastsSubject = new BehaviorSubject<Toast[]>([]);

  /** The toasts currently on screen, oldest first. */
  readonly toasts$: Observable<Toast[]> = this.toastsSubject.asObservable();

  success(message: string): void {
    this.push('success', message);
  }

  error(message: string, errorId?: string): void {
    this.push('error', message, errorId);
  }

  info(message: string): void {
    this.push('info', message);
  }

  dismiss(id: number): void {
    this.toastsSubject.next(this.toastsSubject.value.filter((t) => t.id !== id));
  }

  private push(kind: ToastKind, message: string, errorId?: string): void {
    this.toastsSubject.next([...this.toastsSubject.value, { id: this.nextId++, kind, message, errorId }]);
  }
}
