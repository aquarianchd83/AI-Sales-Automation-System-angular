import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandler,
  HttpInterceptor,
  HttpRequest,
} from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { AnalyticsService } from '../services/analytics.service';
import { NotificationService } from '../services/notification.service';

/** ASP.NET Core ProblemDetails / ValidationProblemDetails shape. */
interface ProblemDetails {
  title?: string;
  detail?: string;
  status?: number;
  errors?: Record<string, string[]>;
  /** Set by the API for an unexpected (500) failure; the platform team finds the full error by this code. */
  errorId?: string;
}

/**
 * Turns API failures into a single readable toast, then rethrows so callers can
 * still react (e.g. re-enable a submit button). 401 is skipped — AuthInterceptor
 * owns that path and either refreshes silently or redirects to /login. So is a customer-facing /public/ page, which explains its own outcomes. So is a refusal for a feature outside the tenant's plan: the menu
 * shows it locked, the dashboard's "Unlock more" names it, and its screens route to its preview page, so a toast on top (from a background call at sign-in) would only nag.
 */
@Injectable()
export class ErrorInterceptor implements HttpInterceptor {
  constructor(
    private readonly notify: NotificationService,
    private readonly analytics: AnalyticsService
  ) {}

  intercept(req: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    return next.handle(req).pipe(
      catchError((error: unknown) => {
        if (error instanceof HttpErrorResponse) {
          // 401s are recorded too: a user bounced back to /login is a prime "stuck" signal.
          this.analytics.trackApiError(req.method, error.url ?? req.url, error.status);
          if (error.status !== 401 && !this.isPlanRefusal(error) && !this.isPublicPage(req)) {
            const errorId = this.toErrorId(error);
            if (req.method === 'GET' && !errorId) {
              // A page that could not load is a problem with the page, not with an action on a record.
              this.notify.bannerError(this.toMessage(error));
            } else {
              this.notify.error(this.toMessage(error), errorId);
            }
          }
        }
        return throwError(() => error);
      })
    );
  }

  /** The customer-facing pages (/public/...) explain every outcome on the page itself; a toast over them would only confuse someone who is not a user of the app. */
  private isPublicPage(req: HttpRequest<unknown>): boolean {
    return req.url.includes('/public/');
  }

  /** The API's 403 for a feature the plan does not include - "Content Studio is not part of your plan. Upgrade to Premium to use it." */
  private isPlanRefusal(error: HttpErrorResponse): boolean {
    return error.status === 403 && /is not part of your plan/i.test(this.toMessage(error));
  }

  private toErrorId(error: HttpErrorResponse): string | undefined {
    const problem = error.error as ProblemDetails | string | null;
    return problem && typeof problem === 'object' && typeof problem.errorId === 'string' ? problem.errorId : undefined;
  }

  private toMessage(error: HttpErrorResponse): string {
    if (error.status === 0) {
      return 'Cannot reach the API. Is the backend running, and does proxy.conf.json point at the right port?';
    }

    const problem = error.error as ProblemDetails | string | null;

    if (typeof problem === 'string' && problem.trim()) {
      return problem;
    }

    if (problem && typeof problem === 'object') {
      const validationMessages = Object.values(problem.errors ?? {}).flat();
      if (validationMessages.length) {
        return validationMessages.join(' ');
      }
      if (problem.detail) {
        return problem.detail;
      }
      if (problem.title) {
        return problem.title;
      }
    }

    switch (error.status) {
      case 402:
        // PlanLimitExceededException (SaaS conversion Phase D) - problem.title already carries the
        // specific "X allows up to N ..." message when present (see the check above this switch),
        // so this generic fallback is only reached if that shape is somehow missing.
        return 'Your plan does not allow this. Upgrade your plan to continue.';
      case 403:
        return 'You do not have permission to perform this action.';
      case 404:
        return 'The requested item was not found.';
      case 409:
        return 'That conflicts with an existing record.';
      default:
        return error.message || 'Something went wrong. Please try again.';
    }
  }
}
