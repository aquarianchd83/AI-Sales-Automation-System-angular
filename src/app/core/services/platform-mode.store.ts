import { Injectable, Injector } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

import { PlatformWhatsAppSettingsService } from './platform-whatsapp-settings.service';
import { RazorpayTestService } from './razorpay-test.service';

export type PlatformMode = 'test' | 'live';

/**
 * Which mode (Test or Live) the platform's WhatsApp number and Razorpay keys are in right now - what the "TEST" / "LIVE" chips beside their menu
 * entries show. Read once when a platform admin opens the console; the two settings pages publish the new mode as soon as it is read or changed,
 * so a chip never lags behind a switch. null until the first answer, and when it cannot be read (no chip then).
 */
@Injectable({ providedIn: 'root' })
export class PlatformModeStore {
  private readonly whatsApp = new BehaviorSubject<PlatformMode | null>(null);
  private readonly razorpay = new BehaviorSubject<PlatformMode | null>(null);

  readonly whatsApp$ = this.whatsApp.asObservable();
  readonly razorpay$ = this.razorpay.asObservable();

  constructor(private readonly injector: Injector) {}

  setWhatsApp(mode: string | null | undefined): void {
    this.whatsApp.next(mode === 'live' ? 'live' : mode === 'test' ? 'test' : null);
  }

  setRazorpay(mode: string | null | undefined): void {
    this.razorpay.next(mode === 'live' ? 'live' : mode === 'test' ? 'test' : null);
  }

  /** Reads both modes. A failure just leaves that chip off; the settings pages still show the mode themselves. */
  load(): void {
    try {
      this.injector
        .get(PlatformWhatsAppSettingsService)
        .get()
        .subscribe({ next: (s) => this.setWhatsApp(s.activeMode ?? 'test'), error: () => undefined });
      this.injector
        .get(RazorpayTestService)
        .getSettings()
        .subscribe({ next: (s) => this.setRazorpay(s.activeMode ?? s.mode), error: () => undefined });
    } catch {
      // Services unavailable: no chips.
    }
  }
}
