import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { MetaAdsSwitch, PlatformFeature, PlatformFeatureSwitch, TestMessagePanelSwitch } from '../models/wallet.model';

@Injectable({ providedIn: 'root' })
export class PlatformFeatureSwitchService {
  private readonly baseUrl = `${environment.apiBaseUrl}/platform/features`;

  constructor(private readonly http: HttpClient) {}

  getAll(): Observable<PlatformFeatureSwitch[]> {
    return this.http.get<PlatformFeatureSwitch[]>(this.baseUrl);
  }

  getMetaAds(): Observable<MetaAdsSwitch> {
    return this.http.get<MetaAdsSwitch>(`${this.baseUrl}/meta-ads`);
  }

  /** Switches Meta Ads on or off for every tenant. Takes effect on the next request, no restart. */
  setMetaAds(enabled: boolean): Observable<MetaAdsSwitch> {
    return this.http.put<MetaAdsSwitch>(`${this.baseUrl}/meta-ads`, { enabled });
  }

  getTestMessagePanel(): Observable<TestMessagePanelSwitch> {
    return this.http.get<TestMessagePanelSwitch>(`${this.baseUrl}/test-message-panel`);
  }

  /** Shows or hides the "Send a test message" panel for every tenant. Takes effect on the next request, no restart. */
  setTestMessagePanel(enabled: boolean): Observable<TestMessagePanelSwitch> {
    return this.http.put<TestMessagePanelSwitch>(`${this.baseUrl}/test-message-panel`, { enabled });
  }

  /** Takes effect on the next request, no restart. */
  setPublished(feature: PlatformFeature, published: boolean): Observable<PlatformFeatureSwitch> {
    return this.http.put<PlatformFeatureSwitch>(`${this.baseUrl}/${feature}`, { published });
  }
}
