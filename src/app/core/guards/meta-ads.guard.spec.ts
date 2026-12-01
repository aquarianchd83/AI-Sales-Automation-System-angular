import { TestBed } from '@angular/core/testing';
import { Router, UrlTree } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { Observable, of, throwError } from 'rxjs';

import { SocialAdsService } from '../services/social-ads.service';
import { metaAdsGuard } from './meta-ads.guard';

describe('metaAdsGuard', () => {
  const run = (answer: Observable<{ enabled: boolean }>) => {
    TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      providers: [{ provide: SocialAdsService, useValue: { getAvailability: () => answer } }],
    });
    let result: boolean | UrlTree | undefined;
    (TestBed.runInInjectionContext(() => metaAdsGuard({} as never, {} as never)) as Observable<boolean | UrlTree>).subscribe((r) => (result = r));
    return { result: result as boolean | UrlTree, router: TestBed.inject(Router) };
  };

  it('lets the tenant in while Meta Ads is on', () => {
    expect(run(of({ enabled: true })).result).toBeTrue();
  });

  it('sends the tenant to the dashboard while Meta Ads is off', () => {
    const { result, router } = run(of({ enabled: false }));
    expect(router.serializeUrl(result as UrlTree)).toBe('/dashboard');
  });

  it('sends the tenant to the dashboard when the switch cannot be read', () => {
    const { result, router } = run(throwError(() => new Error('boom')));
    expect(router.serializeUrl(result as UrlTree)).toBe('/dashboard');
  });
});
