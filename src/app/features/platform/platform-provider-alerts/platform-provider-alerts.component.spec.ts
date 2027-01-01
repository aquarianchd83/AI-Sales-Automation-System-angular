import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { RouterTestingModule } from '@angular/router/testing';
import { of } from 'rxjs';

import { NotificationService } from '../../../core/services/notification.service';
import { ProviderAlert, ProviderAlertService } from '../../../core/services/provider-alert.service';
import { SharedModule } from '../../../shared/shared.module';
import { PlatformProviderAlertsComponent } from './platform-provider-alerts.component';

const ai: ProviderAlert = {
  id: 'a1',
  provider: 'Anthropic',
  kind: 'OutOfFunds',
  tenantId: null,
  tenantName: null,
  title: 'Anthropic has run out of credit. AI features are not working.',
  detail: 'Anthropic is refusing requests because its account has no credit left.',
  providerMessage: 'Your credit balance is too low to access the API.',
  firstSeenUtc: '2027-01-01T17:32:00Z',
  lastSeenUtc: '2027-01-01T17:40:00Z',
  occurrences: 37,
  isOpen: true,
  resolvedAtUtc: null,
  deliveryNote: 'owner in-app and email: sent',
  helpUrl: 'https://console.anthropic.com/settings/billing',
};
const meta: ProviderAlert = {
  ...ai,
  id: 'm1',
  provider: 'Meta WhatsApp',
  kind: 'PaymentBlocked',
  tenantId: 't1',
  tenantName: 'Confianza IT Solutions',
  title: 'Meta cannot send WhatsApp messages: payment method is missing',
  providerMessage: null,
  occurrences: 12,
};

describe('PlatformProviderAlertsComponent', () => {
  let fixture: ComponentFixture<PlatformProviderAlertsComponent>;
  let service: jasmine.SpyObj<ProviderAlertService>;

  function create(alerts: ProviderAlert[]): HTMLElement {
    service = jasmine.createSpyObj('ProviderAlertService', ['getAll', 'resolve']);
    service.getAll.and.returnValue(of(alerts));
    service.resolve.and.returnValue(of({ ...ai, isOpen: false }));

    TestBed.configureTestingModule({
      declarations: [PlatformProviderAlertsComponent],
      imports: [SharedModule, NoopAnimationsModule, RouterTestingModule],
      providers: [
        { provide: ProviderAlertService, useValue: service },
        { provide: NotificationService, useValue: jasmine.createSpyObj('NotificationService', ['success', 'error']) },
      ],
    });
    fixture = TestBed.createComponent(PlatformProviderAlertsComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('says nothing is wrong when no provider has run out of credit', () => {
    expect(create([]).textContent).toContain('No provider has run out of credit');
  });

  it('lists each problem with what to do and a billing link', () => {
    const root = create([ai]);

    expect(root.textContent).toContain('Anthropic has run out of credit');
    expect(root.textContent).toContain('Open Anthropic billing');
    expect(root.textContent).toContain('Your credit balance is too low');
    expect(root.querySelector('a[href="https://console.anthropic.com/settings/billing"]')).not.toBeNull();
  });

  it('offers Message tenant for a tenant-owned Meta payment problem', () => {
    const root = create([meta]);

    expect(root.textContent).toContain('Confianza IT Solutions');
    expect(root.textContent).toContain('Message tenant');
    expect(root.textContent).toContain('View tenant');
  });

  it('marks an alert resolved and reloads the list', () => {
    create([ai]);

    fixture.componentInstance.markResolved(ai);

    expect(service.resolve).toHaveBeenCalledWith('a1');
    expect(service.getAll).toHaveBeenCalledTimes(2);
  });
});
