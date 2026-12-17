import { CommonModule } from '@angular/common';
import { Component, OnDestroy } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { filter, map, distinctUntilChanged } from 'rxjs/operators';

import { Banner, NotificationService } from '../../services/notification.service';

/**
 * Renders NotificationService's banners at the top of the current page. A banner stays until the user closes
 * it or opens another page.
 */
@Component({
  selector: 'app-banner-host',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="banner-stack" *ngIf="(notify.banners$ | async) as banners">
      <div
        *ngFor="let b of banners; trackBy: trackBanner"
        class="banner banner--{{ b.kind }}"
        [attr.role]="b.kind === 'info' ? 'status' : 'alert'"
      >
        <span class="banner-message">
          {{ b.message }}
          <span class="banner-error-id" *ngIf="b.errorId">
            Error ID: <strong>{{ b.errorId }}</strong> · share this with support
            <button type="button" class="banner-copy" (click)="copy(b.errorId)">Copy</button>
          </span>
        </span>
        <button type="button" class="banner-close" (click)="notify.dismissBanner(b.id)">Close</button>
      </div>
    </div>
  `,
  styles: [
    `
      .banner-stack {
        display: flex;
        flex-direction: column;
        gap: 8px;
        margin: 0 0 12px;
      }
      .banner-stack:empty {
        display: none;
      }
      .banner {
        display: flex;
        align-items: flex-start;
        gap: 12px;
        padding: 10px 8px 10px 14px;
        font-size: 14px;
        line-height: 1.4;
        border: 1px solid;
        border-left-width: 5px;
        border-radius: 10px;
      }
      .banner--info {
        color: #1e3a8a;
        background: #eff6ff;
        border-color: #3b82f6;
      }
      .banner--warning {
        color: #78350f;
        background: #fffbeb;
        border-color: #f59e0b;
      }
      .banner--error {
        color: #7f1d1d;
        background: #fef2f2;
        border-color: #dc2626;
      }
      .banner-message {
        flex: 1 1 auto;
        white-space: pre-line;
        overflow-wrap: anywhere;
      }
      .banner-error-id {
        display: block;
        margin-top: 4px;
        font-size: 12px;
      }
      .banner-copy {
        margin-left: 4px;
        padding: 0 6px;
        font: inherit;
        color: inherit;
        cursor: pointer;
        background: transparent;
        border: 1px solid currentColor;
        border-radius: 6px;
      }
      .banner-close {
        flex: 0 0 auto;
        padding: 2px 10px;
        font: inherit;
        font-weight: 600;
        color: inherit;
        cursor: pointer;
        background: transparent;
        border: 0;
        border-radius: 8px;
      }
      .banner-close:hover,
      .banner-close:focus-visible {
        background: rgba(0, 0, 0, 0.08);
      }
    `,
  ],
})
export class BannerHostComponent implements OnDestroy {
  private readonly sub: Subscription;
  private readonly unregister: () => void;

  constructor(readonly notify: NotificationService, router: Router) {
    this.unregister = notify.registerBannerHost();
    // Banners belong to the page they were shown on: clear them when the page (path) changes.
    this.sub = router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        map((e) => e.urlAfterRedirects.split(/[?#]/)[0]),
        distinctUntilChanged()
      )
      .subscribe(() => this.notify.clearBanners());
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
    this.unregister();
  }

  /** Copies the Error ID so it can be pasted to support; silently does nothing where the browser blocks clipboard access. */
  copy(errorId: string): void {
    navigator.clipboard?.writeText(errorId).catch(() => undefined);
  }

  trackBanner(_: number, b: Banner): number {
    return b.id;
  }
}
