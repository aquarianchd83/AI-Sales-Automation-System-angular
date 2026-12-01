import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map } from 'rxjs/operators';
import { of } from 'rxjs';

import { SocialAdsService } from '../services/social-ads.service';

/**
 * Keeps a tenant out of the Social Ads screen while the platform admin has Meta Ads switched off, and sends them to the dashboard. The API refuses the
 * same requests, so this only spares the user a screen full of errors (or a bookmarked link that leads nowhere).
 */
export const metaAdsGuard: CanActivateFn = () => {
  const router = inject(Router);
  return inject(SocialAdsService)
    .getAvailability()
    .pipe(
      map((a) => (a.enabled ? true : router.createUrlTree(['/dashboard']))),
      catchError(() => of(router.createUrlTree(['/dashboard'])))
    );
};
