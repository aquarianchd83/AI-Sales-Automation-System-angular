import { Injectable, Injector } from '@angular/core';
import { of } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';

import { DEFAULT_TENANT_TIMEZONE } from '../utils/tenant-time';
import { TenantProfileService } from './tenant-profile.service';

const KEY = 'wsa.tenantTimezone';

/**
 * The timezone of the signed-in business (set on Business profile, India by default). Campaign times are shown and entered in
 * it, whatever the browser's own timezone is. Read synchronously so a pure pipe can use it; the value is remembered in this
 * browser so the first paint after a reload is already right, and refreshed from the API once per page load.
 */
@Injectable({ providedIn: 'root' })
export class TenantTimezoneService {
  private cached: string | null = null;
  private refreshed = false;

  // The profile service is looked up only when needed: AuthService clears this on sign-out, and a constructor dependency on an
  // HTTP service here would loop back through the HTTP interceptors to AuthService.
  constructor(private readonly injector: Injector) {}

  get timezone(): string {
    if (this.cached === null) {
      try {
        this.cached = localStorage.getItem(KEY);
      } catch {
        this.cached = null;
      }
    }
    return this.cached || DEFAULT_TENANT_TIMEZONE;
  }

  set(timezone: string | null | undefined): void {
    this.cached = timezone || null;
    try {
      if (timezone) {
        localStorage.setItem(KEY, timezone);
      } else {
        localStorage.removeItem(KEY);
      }
    } catch {
      // The in-memory value still applies for this session.
    }
  }

  /** Fetches the business's timezone once per page load. Safe to call from every screen that shows times. */
  refresh(): void {
    if (this.refreshed) {
      return;
    }
    this.refreshed = true;
    this.injector
      .get(TenantProfileService)
      .getProfile()
      .pipe(
        tap((p) => this.set(p.timezone)),
        catchError(() => of(null))
      )
      .subscribe();
  }

  /** Called on sign-out so the next business on this browser does not inherit the previous one's zone. */
  clear(): void {
    this.refreshed = false;
    this.set(null);
  }
}
