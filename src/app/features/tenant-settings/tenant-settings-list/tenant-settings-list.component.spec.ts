import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { RouterTestingModule } from '@angular/router/testing';
import { NEVER, of, throwError } from 'rxjs';

import { TenantCharges, TenantWhatsAppConfig } from '../../../core/models/tenant-settings.model';
import { MessageTemplateService } from '../../../core/services/message-template.service';
import { NotificationService } from '../../../core/services/notification.service';
import { TenantSettingsService } from '../../../core/services/tenant-settings.service';
import { TenantWhatsAppBridgeService } from '../../../core/services/tenant-whatsapp-bridge.service';
import { MetaSignupService } from '../../../core/services/meta-signup.service';
import { EMBEDDED_IN_ONBOARDING } from '../../../core/tokens/embedded-in-onboarding';
import { SharedModule } from '../../../shared/shared.module';
import { TenantSettingsListComponent } from './tenant-settings-list.component';

const charges: TenantCharges = {
  currencyCode: 'USD',
  currencySymbol: '$',
  periodStartUtc: '2026-09-01T00:00:00Z',
  whatsApp: {
    messagesSent: 120,
    billableMessages: 30,
    freeMessages: 90,
    estimatedCostUsd: 0.402,
    estimatedCostLocal: 0.402,
    byCategory: [
      { category: 'Marketing', messages: 20, ratePerMessageUsd: 0.015, estimatedCostUsd: 0.3, estimatedCostLocal: 0.3 },
      { category: 'Utility', messages: 10, ratePerMessageUsd: 0.0102, estimatedCostUsd: 0.102, estimatedCostLocal: 0.102 },
    ],
  },
  leadDiscovery: { runs: 3, leadsSaved: 41, estimatedCostUsd: 1.25, estimatedCostLocal: 1.25 },
  totalEstimatedCostUsd: 1.652,
  totalEstimatedCostLocal: 1.652,
};

describe('TenantSettingsListComponent', () => {
  let fixture: ComponentFixture<TenantSettingsListComponent>;
  let service: jasmine.SpyObj<TenantSettingsService>;
  let bridge: jasmine.SpyObj<TenantWhatsAppBridgeService>;

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  function create(): void {
    fixture = TestBed.createComponent(TenantSettingsListComponent);
    fixture.detectChanges();
  }

  beforeEach(() => {
    service = jasmine.createSpyObj('TenantSettingsService', [
      'getWhatsAppConfig', 'getUsage', 'getCharges', 'getWhatsAppNumber', 'setWhatsAppConnectionMode', 'verifyWhatsAppConfig', 'sendWhatsAppTest', 'getWhatsAppPaymentStatus', 'getWhatsAppTestAvailability', 'getWhatsAppDisplayName',
    ]);
    service.getWhatsAppDisplayName.and.returnValue(of({ state: 'Unavailable', displayPhoneNumber: null, currentName: null, requestedName: null, message: '', canRequest: false }));
    service.getWhatsAppConfig.and.returnValue(of(null));
    service.getWhatsAppTestAvailability.and.returnValue(of({ enabled: true }));
    service.getWhatsAppPaymentStatus.and.returnValue(of({ status: 'NotConfirmed', message: 'No payment method yet. Add one at Meta.' }));
    service.getUsage.and.returnValue(of({ messagesSentThisMonth: 120, maxMessagesPerMonth: 1000 }));
    service.getCharges.and.returnValue(of(charges));
    bridge = jasmine.createSpyObj('TenantWhatsAppBridgeService', ['getProvider', 'getStatus', 'connect', 'disconnect', 'remove']);
    bridge.getProvider.and.returnValue(of({ override: null, effective: 'Meta', platformDefault: 'Meta' }));
    bridge.getStatus.and.returnValue(
      of({ status: 'NotConnected', connectedPhone: null, lastError: null, statusUpdatedAtUtc: null, qrBase64: null, qrRefreshSeconds: null, confirmed: true, bridgeReachable: true })
    );

    TestBed.configureTestingModule({
      declarations: [TenantSettingsListComponent],
      imports: [SharedModule, NoopAnimationsModule, RouterTestingModule],
      providers: [
        { provide: TenantSettingsService, useValue: service },
        {
          provide: MetaSignupService,
          useValue: jasmine.createSpyObj('MetaSignupService', {
            getConfig: of({ enabled: true, appId: '1', configurationId: '2', apiVersion: 'v21.0', issue: null }),
            getStatus: NEVER,
          }),
        },
        {
          provide: MessageTemplateService,
          useValue: jasmine.createSpyObj('MessageTemplateService', {
            getPaged: of({
              items: [
                { id: 't-ok', name: 'Diwali offer', whatsAppTemplateStatus: 'Approved', isActive: true, whatsAppBusinessAccountId: '456' },
                { id: 't-wait', name: 'Waiting one', whatsAppTemplateStatus: 'Pending', isActive: true },
              ],
              page: 1, pageSize: 100, totalCount: 2, totalPages: 1,
            }),
          }),
        },
        { provide: NotificationService, useValue: jasmine.createSpyObj('NotificationService', ['success', 'error']) },
        { provide: TenantWhatsAppBridgeService, useValue: bridge },
      ],
    });
  });

  describe('connection type chosen by the platform admin', () => {
    const provider = (effective: string) => of({ override: null, effective, platformDefault: effective });

    it('shows the Meta setup, and no QR card, when the tenant uses the Cloud API', () => {
      bridge.getProvider.and.returnValue(provider('Meta'));
      create();

      expect(fixture.nativeElement.querySelector('app-meta-connect-card')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('app-whatsapp-qr-channel')).toBeNull();
      expect(text()).toContain('Connection mode');
    });

    it('shows the QR connection instead of the Meta setup when the tenant uses the QR code', () => {
      bridge.getProvider.and.returnValue(provider('QrBridge'));
      create();

      expect(fixture.nativeElement.querySelector('app-whatsapp-qr-channel')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('app-meta-connect-card')).toBeNull();
      expect(text()).not.toContain('Connection mode');
      expect(text()).toContain('Connect with QR code');
      // Usage and charges are not part of the choice.
      expect(text()).toContain('Usage this month');
    });

    it('falls back to the Meta setup when the choice cannot be read', () => {
      bridge.getProvider.and.returnValue(throwError(() => new Error('boom')));
      create();

      expect(fixture.nativeElement.querySelector('app-meta-connect-card')).not.toBeNull();
    });
  });

  it('shows WhatsApp and lead discovery charges with a total', () => {
    create();

    expect(text()).toContain('30 billable of 120 messages');
    expect(text()).toContain('$0.40');
    expect(text()).toContain('Marketing · 20');
    expect(text()).toContain('3 runs ·');
    expect(text()).toContain('41 leads');
    expect(text()).toContain('$1.25');
    expect(text()).toContain('$1.65');
    expect(text()).toContain('your provider invoices are the authority');
  });

  it('keeps four decimals below a unit, so a fraction of a cent is not shown as zero', () => {
    service.getCharges.and.returnValue(
      of({
        ...charges,
        whatsApp: { ...charges.whatsApp, estimatedCostLocal: 0.0072, byCategory: [] },
        leadDiscovery: { ...charges.leadDiscovery, runs: 0, leadsSaved: 0, estimatedCostLocal: 0 },
        totalEstimatedCostLocal: 0.0072,
      })
    );
    create();

    expect(text()).toContain('$0.0072');
    expect(text()).toContain('Replies inside an open conversation are free.');
  });

  it('says so when charges cannot be loaded, without breaking the rest of the page', () => {
    service.getCharges.and.returnValue(throwError(() => new Error('boom')));
    create();

    expect(text()).toContain("We couldn't load your charges right now.");
    expect(text()).toContain('Usage this month');
  });

  describe('connection mode', () => {
    const connected: TenantWhatsAppConfig = {
      phoneNumberId: '1098765',
      whatsAppBusinessAccountId: '2233445',
      hasAccessToken: true,
      hasAppSecret: true,
      apiVersion: 'v19.0',
      apiBaseUrl: 'https://graph.facebook.com/',
      isConnected: true,
      hasWebhookVerifyToken: false,
      appId: null,
      connectionMode: null,
    };

    const root = () => fixture.nativeElement as HTMLElement;
    const toggles = () => Array.from(root().querySelectorAll<HTMLElement>('mat-button-toggle'));
    const checkedModes = () => toggles().filter((t) => t.classList.contains('mat-button-toggle-checked')).map((t) => t.textContent?.trim());
    const click = (label: string) => {
      toggles().find((t) => t.textContent?.includes(label))!.querySelector('button')!.click();
      fixture.detectChanges();
    };
    const metaCardHidden = () => root().querySelector('.meta-card')!.classList.contains('mode-hidden');
    const manualHidden = () => root().querySelector('.manual-panel')!.classList.contains('mode-hidden');

    it('starts on Automatic when nothing was chosen, with exactly one option selected and the manual side hidden', () => {
      create();

      expect(checkedModes().length).toBe(1);
      expect(checkedModes()[0]).toContain('Automatic Connection');
      expect(metaCardHidden()).toBeFalse();
      expect(manualHidden()).toBeTrue();
    });

    it('shows the saved mode when the page opens', () => {
      service.getWhatsAppConfig.and.returnValue(of({ ...connected, connectionMode: 'Manual' }));
      create();

      expect(checkedModes()).toEqual([jasmine.stringMatching('Manual Connection') as unknown as string]);
      expect(metaCardHidden()).toBeTrue();
      expect(manualHidden()).toBeFalse();
    });

    it('treats a connection saved before modes existed as Automatic and does not write anything', () => {
      service.getWhatsAppConfig.and.returnValue(of({ ...connected, connectionMode: null }));
      create();

      expect(checkedModes()[0]).toContain('Automatic Connection');
      expect(service.setWhatsAppConnectionMode).not.toHaveBeenCalled();
    });

    it('selecting one mode deselects the other, in both directions, and saves each', () => {
      service.getWhatsAppConfig.and.returnValue(of({ ...connected, connectionMode: 'Automatic' }));
      service.setWhatsAppConnectionMode.and.callFake((mode) => of({ ...connected, connectionMode: mode }));
      create();

      click('Manual Connection');
      expect(service.setWhatsAppConnectionMode).toHaveBeenCalledOnceWith('Manual');
      expect(checkedModes().length).toBe(1);
      expect(checkedModes()[0]).toContain('Manual Connection');
      expect(manualHidden()).toBeFalse();
      expect(metaCardHidden()).toBeTrue();

      click('Automatic Connection');
      expect(service.setWhatsAppConnectionMode).toHaveBeenCalledWith('Automatic');
      expect(checkedModes().length).toBe(1);
      expect(checkedModes()[0]).toContain('Automatic Connection');
      expect(metaCardHidden()).toBeFalse();
      expect(manualHidden()).toBeTrue();
    });

    it('does not claim a mode that failed to save: the previous one stays selected and nothing is announced', () => {
      service.getWhatsAppConfig.and.returnValue(of({ ...connected, connectionMode: 'Automatic' }));
      service.setWhatsAppConnectionMode.and.returnValue(throwError(() => new Error('boom')));
      create();
      const notify = TestBed.inject(NotificationService) as jasmine.SpyObj<NotificationService>;

      click('Manual Connection');

      expect(checkedModes()).toEqual([jasmine.stringMatching('Automatic Connection') as unknown as string]);
      expect(metaCardHidden()).toBeFalse();
      expect(manualHidden()).toBeTrue();
      expect(notify.success).not.toHaveBeenCalled();
    });

    it('with nothing connected yet it only chooses the side to show - there is no record to write', () => {
      create();

      click('Manual Connection');

      expect(service.setWhatsAppConnectionMode).not.toHaveBeenCalled();
      expect(checkedModes()[0]).toContain('Manual Connection');
      expect(manualHidden()).toBeFalse();
    });

    it('sends Manual with the connection when the manual form saves it', () => {
      create();

      const form = root().querySelector('app-whatsapp-connection-form');
      expect(form).toBeTruthy();
      expect(fixture.debugElement.query((d) => d.name === 'app-whatsapp-connection-form').componentInstance.connectionMode).toBe('Manual');
    });
  });

  describe('the WhatsApp number', () => {
    it('is never typed here - Meta asks for it, so there is no number field or save button', () => {
      create();
      const root = fixture.nativeElement as HTMLElement;

      expect(root.querySelector('.number-card')).toBeNull();
      expect(root.querySelector('input[type=tel]:not([data-testid="test-to"])')).toBeNull(); // the only number box is the test message's recipient
      expect(text()).not.toContain('Save number');
      expect(service.getWhatsAppNumber).not.toHaveBeenCalled();
      expect(root.querySelector('app-meta-connect-card')).toBeTruthy();
    });
  });

  describe('verify and test message', () => {
    const saved = {
      phoneNumberId: '123', whatsAppBusinessAccountId: '456', hasAccessToken: true, hasAppSecret: false, apiVersion: 'v25.0',
      apiBaseUrl: 'https://graph.facebook.com/', isConnected: true, hasWebhookVerifyToken: false, appId: null,
      verifiedAtUtc: null, verificationError: null, verifiedDisplayPhoneNumber: null, verifiedName: null, connectionMode: 'Automatic',
    } as unknown as TenantWhatsAppConfig;
    const click = (id: string) => ((fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${id}"]`) as HTMLButtonElement).click();

    it('shows both panels, with the buttons off until a connection is saved', () => {
      create();
      const root = fixture.nativeElement as HTMLElement;

      expect(text()).toContain('Verify the connection');
      expect(text()).toContain('Send a test message');
      expect((root.querySelector('[data-testid="verify-btn"]') as HTMLButtonElement).disabled).toBeTrue();
      expect(root.querySelector('[data-testid="verify-needs-setup"]')).not.toBeNull();
    });

    it('shows the WABA id and number once something is saved', () => {
      service.getWhatsAppConfig.and.returnValue(of({ ...saved, verifiedDisplayPhoneNumber: '+1 555-831-0681' }));
      create();

      const ids = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="connection-ids"]')!.textContent!;
      expect(ids).toContain('456');
      expect(ids).toContain('+1 555-831-0681');
    });

    it('verifies and says plainly that the connection works', () => {
      service.getWhatsAppConfig.and.returnValue(of(saved));
      service.verifyWhatsAppConfig.and.returnValue(of({ ...saved, verifiedAtUtc: '2026-12-15T07:00:00', verifiedDisplayPhoneNumber: '+1 555-831-0681' }));
      create();
      click('verify-btn');
      fixture.detectChanges();

      expect(service.verifyWhatsAppConfig).toHaveBeenCalled();
      expect(text()).toContain('Connection works. WhatsApp confirmed +1 555-831-0681');
    });

    it('explains a failed verification and what to do next', () => {
      service.getWhatsAppConfig.and.returnValue(of(saved));
      service.verifyWhatsAppConfig.and.returnValue(of({ ...saved, verificationError: 'The access token has expired.' }));
      create();
      click('verify-btn');
      fixture.detectChanges();

      expect(text()).toContain('The connection does not work yet. The access token has expired.');
      expect(text()).toContain('Reconnect WhatsApp above');
    });

    it('sends the test message to the typed number and shows the answer', () => {
      service.getWhatsAppConfig.and.returnValue(of(saved));
      service.sendWhatsAppTest.and.returnValue(of({ success: true, message: 'Test message sent to +919876543210.' }));
      create();
      fixture.componentInstance.testTemplate.setValue('t-ok');
      fixture.componentInstance.testTo.setValue('+919876543210');
      click('test-btn');
      fixture.detectChanges();

      expect(service.sendWhatsAppTest).toHaveBeenCalledWith('+919876543210', 't-ok');
      expect(text()).toContain('Test message sent to +919876543210.');
    });

    it('warns that Meta needs a payment method until one is confirmed', () => {
      service.getWhatsAppConfig.and.returnValue(of(saved));
      create();
      const root = fixture.nativeElement as HTMLElement;

      expect(root.querySelector('[data-testid="payment-notice"]')!.textContent).toContain('No payment method yet. Add one at Meta.');
      expect(root.querySelector('[data-testid="payment-row"]')!.textContent).toContain('Not confirmed');
    });

    it('hides the warning once Meta shows a payment method', () => {
      service.getWhatsAppConfig.and.returnValue(of(saved));
      service.getWhatsAppPaymentStatus.and.returnValue(of({ status: 'Confirmed', message: 'ok' }));
      create();
      const root = fixture.nativeElement as HTMLElement;

      expect(root.querySelector('[data-testid="payment-notice"]')).toBeNull();
      expect(root.querySelector('[data-testid="payment-row"]')!.textContent).toContain('Added');
    });

    it('still warns when nothing is connected yet', () => {
      create();

      expect(fixture.nativeElement.querySelector('[data-testid="payment-notice"]')!.textContent).toContain('Payment settings');
    });

    it('lists only approved templates and sends the chosen one', () => {
      service.getWhatsAppConfig.and.returnValue(of(saved));
      service.sendWhatsAppTest.and.returnValue(of({ success: true, message: 'Test message sent.' }));
      create();

      expect(fixture.componentInstance.approvedTemplates.map((t) => t.id)).toEqual(['t-ok']);
      fixture.componentInstance.testTemplate.setValue('t-ok');
      fixture.componentInstance.testTo.setValue('+919876543210');
      click('test-btn');

      expect(service.sendWhatsAppTest).toHaveBeenCalledWith('+919876543210', 't-ok');
    });

    it('reloads the template list when the connected WhatsApp account changes', () => {
      service.getWhatsAppConfig.and.returnValue(of(saved));
      service.verifyWhatsAppConfig.and.returnValue(of({ ...saved, whatsAppBusinessAccountId: '789' }));
      create();
      const templates = TestBed.inject(MessageTemplateService) as jasmine.SpyObj<MessageTemplateService>;
      templates.getPaged.and.returnValue(of({ items: [], page: 1, pageSize: 100, totalCount: 0, totalPages: 0 }));
      fixture.componentInstance.testTemplate.setValue('t-ok');

      click('verify-btn');

      expect(templates.getPaged).toHaveBeenCalledTimes(2);
      expect(fixture.componentInstance.approvedTemplates).toEqual([]);
      expect(fixture.componentInstance.testTemplate.value).toBeNull();
    });

    it('asks to create a template and disables sending when none is approved', () => {
      service.getWhatsAppConfig.and.returnValue(of(saved));
      create();
      const templates = TestBed.inject(MessageTemplateService) as jasmine.SpyObj<MessageTemplateService>;
      templates.getPaged.and.returnValue(of({ items: [], page: 1, pageSize: 100, totalCount: 0, totalPages: 0 }));
      click('verify-btn');
      fixture.componentInstance.approvedTemplates = [];
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;

      expect(root.querySelector('[data-testid="no-approved-hint"]')!.textContent).toContain('Create one in Message Templates');
      expect(root.querySelector('[data-testid="no-approved-hint"]')!.textContent).not.toContain('sample');
      expect((root.querySelector('[data-testid="test-btn"]') as HTMLButtonElement).disabled).toBeTrue();
    });

    it('does not send without a valid number', () => {
      service.getWhatsAppConfig.and.returnValue(of(saved));
      create();
      fixture.componentInstance.testTo.setValue('98765');
      click('test-btn');

      expect(service.sendWhatsAppTest).not.toHaveBeenCalled();
    });

    it('is not shown for the QR connection', () => {
      bridge.getProvider.and.returnValue(of({ override: null, effective: 'QrBridge', platformDefault: 'QrBridge' }));
      create();

      expect(fixture.nativeElement.querySelector('[data-testid="check-and-test"]')).toBeNull();
    });
  });

  describe('inside onboarding', () => {
    beforeEach(() => {
      TestBed.overrideProvider(EMBEDDED_IN_ONBOARDING, { useValue: true });
      TestBed.configureTestingModule({ providers: [{ provide: EMBEDDED_IN_ONBOARDING, useValue: true }] });
    });

    it('shows only Connect with Meta - no manual credentials, usage, charges or job links', () => {
      create();
      const root = fixture.nativeElement as HTMLElement;

      expect(root.querySelector('app-meta-connect-card')).toBeTruthy();
      expect(root.textContent).toContain('Connect with Meta');
      expect(root.querySelector('app-whatsapp-connection-form')).toBeNull();
      expect(root.querySelector('mat-button-toggle-group')).toBeNull(); // no mode choice here: Connect with Meta only
      expect(root.querySelector('.meta-card')!.classList.contains('mode-hidden')).toBeFalse();
      expect(root.textContent).not.toContain('Charges this month');
      expect(root.textContent).not.toContain('Manage job schedules');
      expect(root.querySelector('app-page-header')).toBeNull();
    });

    it('does not fetch what it is not showing', () => {
      create();

      expect(service.getWhatsAppConfig).toHaveBeenCalled(); // Connect with Meta needs the saved connection
      expect(service.getUsage).not.toHaveBeenCalled();
      expect(service.getCharges).not.toHaveBeenCalled();
    });
  });
  it('hides the test message panel when the platform admin switched it off', () => {
    service.getWhatsAppTestAvailability.and.returnValue(of({ enabled: false }));
    service.getWhatsAppConfig.and.returnValue(of({ phoneNumberId: '1', hasAccessToken: true } as any));
    create();

    expect(fixture.nativeElement.querySelector('[data-testid="test-panel"]')).toBeNull();
  });
});
