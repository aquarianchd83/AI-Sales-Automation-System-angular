import { TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of } from 'rxjs';

import { WhatsAppDisplayName } from '../../../core/models/tenant-settings.model';
import { NotificationService } from '../../../core/services/notification.service';
import { PlatformWhatsAppSettingsService } from '../../../core/services/platform-whatsapp-settings.service';
import { TenantSettingsService } from '../../../core/services/tenant-settings.service';
import { SharedModule } from '../../shared.module';
import { WhatsAppDisplayNameComponent } from './whatsapp-display-name.component';

const approved: WhatsAppDisplayName = {
  state: 'Approved', displayPhoneNumber: '+91 90000 00000', currentName: 'AiSaarthi', requestedName: null, message: 'Customers see "AiSaarthi" as your business name.', canRequest: true,
};
const pending: WhatsAppDisplayName = { ...approved, state: 'Pending', requestedName: 'AiSaarthi Support', message: 'Meta is reviewing the new name.' };
const test: WhatsAppDisplayName = { state: 'Unavailable', displayPhoneNumber: null, currentName: null, requestedName: null, message: 'This is a Test number.', canRequest: false };

describe('WhatsAppDisplayNameComponent', () => {
  const create = (scope: 'tenant' | 'platform', info: WhatsAppDisplayName, after?: WhatsAppDisplayName) => {
    const notify = { success: jasmine.createSpy('success'), error: jasmine.createSpy('error') };
    const tenant = { getWhatsAppDisplayName: () => of(info), requestWhatsAppDisplayName: jasmine.createSpy('reqT').and.returnValue(of(after ?? info)) };
    const platform = { getDisplayName: () => of(info), requestDisplayName: jasmine.createSpy('reqP').and.returnValue(of(after ?? info)) };
    TestBed.configureTestingModule({
      imports: [SharedModule, NoopAnimationsModule],
      providers: [
        { provide: NotificationService, useValue: notify },
        { provide: TenantSettingsService, useValue: tenant },
        { provide: PlatformWhatsAppSettingsService, useValue: platform },
      ],
    });
    const fixture = TestBed.createComponent(WhatsAppDisplayNameComponent);
    fixture.componentInstance.scope = scope;
    fixture.detectChanges();
    return { fixture, notify, tenant, platform };
  };

  it('shows the approved name and status', () => {
    const { fixture } = create('tenant', approved);
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="display-name-chip"]')?.textContent).toContain('Approved');
    // An approved name starts collapsed: the summary shows the name, the details open on click.
    expect(el.querySelector('[data-testid="display-name-summary"]')?.textContent).toContain('AiSaarthi');
    expect(el.querySelector('[data-testid="display-name-current"]')).toBeNull();
    (el.querySelector('[data-testid="display-name-toggle"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="display-name-current"]')?.textContent).toContain('AiSaarthi');
  });

  it('hides the form when a change cannot be requested (test number)', () => {
    const { fixture } = create('platform', test);
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="display-name-input"]')).toBeNull();
    expect(el.querySelector('[data-testid="display-name-message"]')?.textContent).toContain('Test number');
  });

  it('requests a change through the platform service and confirms it', () => {
    const { fixture, notify, platform } = create('platform', approved, pending);
    fixture.componentInstance.newName = 'AiSaarthi Support';
    expect(fixture.componentInstance.canSend).toBeTrue();
    fixture.componentInstance.request();
    expect(platform.requestDisplayName).toHaveBeenCalledWith('AiSaarthi Support');
    expect(notify.success).toHaveBeenCalled();
    expect(fixture.componentInstance.info?.state).toBe('Pending');
  });

  it('uses the tenant service for a tenant', () => {
    const { fixture, tenant } = create('tenant', approved, pending);
    fixture.componentInstance.newName = 'AiSaarthi Support';
    fixture.componentInstance.request();
    expect(tenant.requestWhatsAppDisplayName).toHaveBeenCalledWith('AiSaarthi Support');
  });
});
