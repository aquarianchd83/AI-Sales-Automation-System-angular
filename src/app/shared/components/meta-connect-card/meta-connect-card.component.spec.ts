import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { RouterTestingModule } from '@angular/router/testing';
import { of } from 'rxjs';

import { CompleteMetaSignupRequest, MetaIssue, MetaSignupClientConfig, MetaSignupResult } from '../../../core/models/meta-signup.model';
import { TenantWhatsAppConfig } from '../../../core/models/tenant-settings.model';
import { MetaSignupService } from '../../../core/services/meta-signup.service';
import { NotificationService } from '../../../core/services/notification.service';
import { SharedModule } from '../../shared.module';
import { MetaConnectCardComponent } from './meta-connect-card.component';

const enabled: MetaSignupClientConfig = { enabled: true, appId: '123', configurationId: '456', apiVersion: 'v21.0', issue: null };

const connected: TenantWhatsAppConfig = {
  phoneNumberId: '1',
  whatsAppBusinessAccountId: '2',
  hasAccessToken: true,
  hasAppSecret: true,
  apiVersion: 'v21.0',
  apiBaseUrl: 'https://graph.facebook.com/',
  isConnected: true,
  hasWebhookVerifyToken: false,
  appId: '123',
  verifiedAtUtc: '2026-10-09T10:00:00Z',
  verifiedDisplayPhoneNumber: '+91 98765 43210',
  verifiedName: 'Acme',
};

const cancel: CompleteMetaSignupRequest = {
  code: null, wabaId: null, phoneNumberId: null, clientEvent: 'CANCEL', clientStep: null, clientErrorMessage: null,
};

function issue(partial: Partial<MetaIssue>): MetaIssue {
  return {
    code: 'x', step: 'authorization', title: 'Title', message: 'Message', primaryAction: 'Reconnect',
    secondaryAction: null, retryable: false, reference: null, ...partial,
  };
}

describe('MetaConnectCardComponent', () => {
  let fixture: ComponentFixture<MetaConnectCardComponent>;
  let service: jasmine.SpyObj<MetaSignupService>;

  const el = (): HTMLElement => fixture.nativeElement;
  const button = (label: string): HTMLElement | undefined =>
    Array.from(el().querySelectorAll<HTMLElement>('button, a')).find((b) => b.textContent!.includes(label));

  function create(config: TenantWhatsAppConfig | null, clientConfig = enabled): void {
    service.getConfig.and.returnValue(of(clientConfig));
    fixture = TestBed.createComponent(MetaConnectCardComponent);
    fixture.componentInstance.config = config;
    fixture.detectChanges();
  }

  beforeEach(() => {
    service = jasmine.createSpyObj('MetaSignupService', ['getConfig', 'getStatus', 'getTemplates', 'complete', 'resume', 'launch']);
    TestBed.configureTestingModule({
      imports: [SharedModule, NoopAnimationsModule, RouterTestingModule],
      providers: [
        { provide: MetaSignupService, useValue: service },
        { provide: NotificationService, useValue: jasmine.createSpyObj('NotificationService', ['success', 'error']) },
      ],
    });
  });

  it('offers Connect with Meta, explains the steps and asks for no number', () => {
    create(null);

    expect(button('Connect with Meta')!.hasAttribute('disabled')).toBeFalse();
    expect(el().textContent).toContain('Sign in and pick your number');
    expect(el().querySelector('input:not([type=checkbox])')).toBeNull();
    expect(service.getStatus).not.toHaveBeenCalled();
  });

  it('starts Meta sign-in in coexistence mode when the number is also on the WhatsApp Business app', () => {
    create(null);
    service.launch.and.returnValue(new Promise(() => undefined));

    (el().querySelector('input[type=checkbox]') as HTMLInputElement).click();
    fixture.detectChanges();
    expect(el().textContent).toContain('earlier chats are copied here');
    button('Connect with Meta')!.click();

    expect(service.launch).toHaveBeenCalledWith(jasmine.anything(), true);
  });

  it('tells the tenant plainly, with no dead button, when the platform has not set Meta up', () => {
    create(null, { ...enabled, enabled: false, issue: issue({ title: 'Connect with Meta is not available yet', primaryAction: 'ContactSupport' }) });

    expect(button('Connect with Meta')).toBeUndefined();
    expect(el().textContent).toContain("isn't available yet");
    expect(el().textContent).toContain('Nothing is needed from you');
    expect(el().textContent).not.toContain('contact platform support');
  });

  it('does not let a saved-connection problem hide that the platform is not ready', () => {
    service.getStatus.and.returnValue(of({
      status: 'ActionRequired',
      steps: [{ key: 'verification', title: 'Final check', status: 'ActionRequired', detail: 'Your Meta connection has expired' }],
      issue: issue({ code: 'token_expired', title: 'Your Meta connection has expired', primaryAction: 'Reconnect' }),
      config: connected,
      templates: null,
    }));
    create(connected, { ...enabled, enabled: false, issue: null });

    expect(el().textContent).toContain('Your Meta connection has expired');
    expect(el().textContent).toContain("isn't available yet");
    expect(button('Reconnect with Meta')).toBeUndefined();
  });

  it('offers exactly one Reconnect button when the Meta connection has expired', () => {
    service.getStatus.and.returnValue(of({
      status: 'ActionRequired',
      steps: [{ key: 'verification', title: 'Final check', status: 'ActionRequired', detail: 'Your Meta connection has expired' }],
      issue: issue({ code: 'token_expired', title: 'Your Meta connection has expired', primaryAction: 'Reconnect' }),
      config: connected,
      templates: null,
    }));
    create(connected);

    const reconnects = Array.from(el().querySelectorAll<HTMLElement>('button, a')).filter((b) => b.textContent!.includes('Reconnect with Meta'));
    expect(reconnects.length).toBe(1);
    expect(reconnects[0].hasAttribute('disabled')).toBeFalse();
  });

  it('shows a cancelled sign-in as an instruction to reconnect, with nothing raw from Meta', async () => {
    create(null);
    const result: MetaSignupResult = {
      status: 'ActionRequired',
      steps: [{ key: 'authorization', title: 'Meta authorization', status: 'ActionRequired', detail: 'Sign-in with Meta was not finished.' }],
      issue: issue({ title: 'Meta sign-in was not completed', message: 'Please reconnect your account and grant the required permissions.' }),
      config: null,
      templates: null,
    };
    service.launch.and.returnValue(Promise.resolve(cancel));
    service.complete.and.returnValue(of(result));

    button('Connect with Meta')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(service.complete).toHaveBeenCalledWith(cancel);
    const alert = el().querySelector('[role=alert]')!.textContent!;
    expect(alert).toContain('Meta sign-in was not completed');
    expect(alert).toContain('Stopped at: Meta authorization');
    expect(alert).toContain('What happened');
    expect(alert).toContain('What to do next');
    expect(alert).toContain('Reconnect with Meta');
    expect(el().textContent).toContain('Action required');
    expect(button('Reconnect with Meta')).toBeTruthy();
  });

  it('shows the templates Meta holds when asked, and not before', () => {
    service.getStatus.and.returnValue(of({
      status: 'Completed',
      steps: [{ key: 'templates', title: 'Message templates', status: 'Completed', detail: '0 approved, 1 awaiting Meta, 0 rejected.' }],
      issue: null,
      config: connected,
      templates: null,
    }));
    service.getTemplates.and.returnValue(of({
      whatsAppBusinessAccountId: '2',
      templates: [{ name: 'initial_message', language: 'en', status: 'Awaiting Meta', note: 'Meta is still reviewing it.' }],
      error: null,
    }));
    create(connected);
    expect(service.getTemplates).not.toHaveBeenCalled();

    button('Show templates on Meta')!.click();
    fixture.detectChanges();

    expect(service.getTemplates).toHaveBeenCalledTimes(1);
    expect(el().textContent).toContain('initial_message');
    expect(el().textContent).toContain('Awaiting Meta');
    expect(button('Hide templates on Meta')).toBeTruthy();
  });

  it('reloads the Meta template list when the connected WhatsApp account changes', () => {
    service.getStatus.and.returnValue(of({ status: 'Completed', steps: [{ key: 'templates', title: 'Message templates', status: 'Completed', detail: '1 approved.' }], issue: null, config: connected, templates: null }));
    service.getTemplates.and.returnValue(of({ whatsAppBusinessAccountId: '2', templates: [{ name: 'old_one', language: 'en', status: 'Approved', note: null }], error: null } as any));
    create(connected);
    button('Show templates on Meta')!.click();
    fixture.detectChanges();
    expect(el().textContent).toContain('old_one');

    service.getTemplates.and.returnValue(of({ whatsAppBusinessAccountId: '9', templates: [{ name: 'new_one', language: 'en', status: 'Approved', note: null }], error: null } as any));
    const card = fixture.componentInstance;
    const before = card.config!;
    card.config = { ...before, whatsAppBusinessAccountId: '9' };
    card.ngOnChanges({ config: { previousValue: before, currentValue: card.config, firstChange: false, isFirstChange: () => false } });
    fixture.detectChanges();

    expect(service.getTemplates).toHaveBeenCalledTimes(2);
    expect(el().textContent).toContain('new_one');
    expect(el().textContent).not.toContain('old_one');
  });

  it('clears the old sign-in note when the page verifies the connection', () => {
    service.getStatus.and.returnValue(of({ status: 'Completed', steps: [], issue: null, config: connected, templates: null }));
    create(connected);
    const card = fixture.componentInstance;
    card.attemptIssue = issue({ title: 'Meta sign-in was not completed' });

    card.config = { ...connected, verifiedAtUtc: '2026-12-16T09:00:00Z' };
    card.ngOnChanges({ config: { previousValue: connected, currentValue: card.config, firstChange: false, isFirstChange: () => false } });
    fixture.detectChanges();

    expect(card.attemptIssue).toBeNull();
    expect(el().textContent).not.toContain('Your new sign-in was not completed');
  });

  it('keeps showing a working connection as connected when a new sign-in is closed', async () => {
    const working: MetaSignupResult = {
      status: 'Completed',
      steps: [{ key: 'verification', title: 'Final check', status: 'Completed', detail: '+91 98765 43210' }],
      issue: null,
      config: connected,
      templates: null,
    };
    const cancelled: MetaSignupResult = {
      status: 'ActionRequired',
      steps: [{ key: 'authorization', title: 'Meta authorization', status: 'ActionRequired', detail: 'Sign-in with Meta was not finished.' }],
      issue: issue({ title: 'Meta sign-in was not completed', message: 'Meta authorization was not completed.' }),
      config: connected,
      templates: null,
    };
    service.getStatus.and.returnValue(of(working));
    create(connected);
    service.launch.and.returnValue(Promise.resolve(cancel));
    service.complete.and.returnValue(of(cancelled));

    button('Reconnect with Meta')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el().querySelector('[role=alert]')).toBeNull();
    expect(el().textContent).toContain('WhatsApp is active');
    expect(el().textContent).toContain('Your existing WhatsApp connection was not changed');
    expect(el().textContent).not.toContain('Action required');
  });

  it('retries from the saved state, without a new Meta sign-in', () => {
    service.getStatus.and.returnValue(of({
      status: 'Failed',
      steps: [{ key: 'webhook', title: 'Message notifications', status: 'Failed', detail: null }],
      issue: issue({ code: 'meta_temporary', primaryAction: 'Retry', retryable: true, title: 'Meta is temporarily unavailable' }),
      config: connected,
      templates: null,
    }));
    service.resume.and.returnValue(of({
      status: 'Completed',
      steps: [{ key: 'webhook', title: 'Message notifications', status: 'Completed', detail: null }],
      issue: null,
      config: connected,
      templates: { total: 3, approved: 2, pending: 1, rejected: 0 },
    }));
    create(connected);

    button('Retry')!.click();
    fixture.detectChanges();

    expect(service.resume).toHaveBeenCalled();
    expect(service.launch).not.toHaveBeenCalled();
    expect(el().textContent).toContain('WhatsApp is active');
  });

  it('is not active until Meta has confirmed everything', () => {
    service.getStatus.and.returnValue(of({
      status: 'ActionRequired',
      steps: [{ key: 'registration', title: 'Number registration', status: 'ActionRequired', detail: 'The number is not registered for messaging yet.' }],
      issue: null,
      config: connected,
      templates: null,
    }));
    create(connected);

    expect(el().textContent).not.toContain('WhatsApp is active');
    expect(el().textContent).toContain('Action required');
  });
});
