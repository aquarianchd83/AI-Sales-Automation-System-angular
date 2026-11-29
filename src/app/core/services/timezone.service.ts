import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { catchError, shareReplay } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { TimeZoneOption } from '../models/billing.model';

/** The public timezone catalog (GET /timezones, no auth required) — the signup page's picker, the
 * tenant's own Workspace settings editor, and the Platform Admin Console's tenant detail override
 * all read from this same service, so none of them can drift out of sync with each other.
 *
 * The list is fixed in the API build, so it is fetched once per tab and shared; a failed read is
 * not kept, so the next screen that asks tries again. */
@Injectable({ providedIn: 'root' })
export class TimeZoneService {
  private readonly baseUrl = `${environment.apiBaseUrl}/timezones`;
  private timezones$?: Observable<TimeZoneOption[]>;

  constructor(private readonly http: HttpClient) {}

  getTimezones(): Observable<TimeZoneOption[]> {
    this.timezones$ ??= this.http.get<TimeZoneOption[]>(this.baseUrl).pipe(
      catchError((error) => {
        this.timezones$ = undefined;
        return throwError(() => error);
      }),
      shareReplay(1)
    );
    return this.timezones$;
  }
}
