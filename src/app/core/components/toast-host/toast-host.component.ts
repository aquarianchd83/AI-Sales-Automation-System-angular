import { Component } from '@angular/core';

import { NotificationService, Toast } from '../../services/notification.service';

/** Renders NotificationService's toasts as a top-right stack; newest at the bottom, each closed only by Dismiss. */
@Component({
  selector: 'app-toast-host',
  template: `
    <div class="toast-stack" aria-live="polite">
      <div
        *ngFor="let t of notify.toasts$ | async; trackBy: trackToast"
        class="toast toast--{{ t.kind }}"
        [attr.role]="t.kind === 'error' ? 'alert' : 'status'"
      >
        <span class="toast-message">{{ t.message }}</span>
        <button type="button" class="toast-dismiss" (click)="notify.dismiss(t.id)">Dismiss</button>
      </div>
    </div>
  `,
  styles: [
    `
      .toast-stack {
        position: fixed;
        top: 16px;
        right: 16px;
        /* Above Material dialogs and menus (cdk overlay is 1000). */
        z-index: 1100;
        display: flex;
        flex-direction: column;
        gap: 8px;
        width: min(420px, calc(100vw - 32px));
        max-height: calc(100vh - 32px);
        overflow-y: auto;
        pointer-events: none;
      }
      .toast {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 12px 8px 12px 16px;
        color: #fff;
        font-size: 14px;
        line-height: 1.4;
        border-radius: 12px;
        box-shadow: 0 10px 30px rgba(15, 23, 42, 0.18);
        pointer-events: auto;
        animation: toast-in 160ms ease-out;
      }
      .toast--success {
        background: #1e7e34;
      }
      .toast--error {
        background: #b3261e;
      }
      .toast--info {
        background: #37474f;
      }
      .toast-message {
        flex: 1 1 auto;
        white-space: pre-line;
        overflow-wrap: anywhere;
      }
      .toast-dismiss {
        flex: 0 0 auto;
        padding: 6px 10px;
        font: inherit;
        font-weight: 600;
        color: #fff;
        cursor: pointer;
        background: transparent;
        border: 0;
        border-radius: 8px;
      }
      .toast-dismiss:hover,
      .toast-dismiss:focus-visible {
        background: rgba(255, 255, 255, 0.16);
      }
      @keyframes toast-in {
        from {
          opacity: 0;
          transform: translateY(-6px);
        }
        to {
          opacity: 1;
          transform: none;
        }
      }
    `,
  ],
})
export class ToastHostComponent {
  constructor(readonly notify: NotificationService) {}

  trackToast(_: number, t: Toast): number {
    return t.id;
  }
}
