import { TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of } from 'rxjs';

import { PlatformWhatsAppSettings, PlatformWhatsAppSlot } from '../../../core/models/platform-whatsapp.model';
import { SettingItem } from '../../../core/models/settings.model';
import { NotificationService } from '../../../core/services/notification.service';
import { PlatformWhatsAppSettingsService } from '../../../core/services/platform-whatsapp-settings.service';
import { SettingsService } from '../../../core/services/settings.service';
import { SharedModule } from '../../../shared/shared.module';
import { PlatformWhatsAppSettingsComponent } from './platform-whatsapp-settings.component';

const stored = (over: Partial<PlatformWhatsAppSettings> = {}): PlatformWhatsAppSettings => ({
  enabled: true,
  phoneNumberId: '123456789012345',
  whatsAppBusinessAccountId: '987654321098765',
  hasAccessToken: true,
  accessTokenHint: '••••9876',
  apiVersion: 'v19.0',
  apiBaseUrl: 'https://graph.facebook.com/',
  isConfigured: true,
  canManageTemplates: true,
  ...over,
});

describe('PlatformWhatsAppSettingsComponent', () => {
  let service: jasmine.SpyObj<PlatformWhatsAppSettingsService>;
  let notify: jasmine.SpyObj<NotificationService>;

  const item = (key: string, over: Partial<SettingItem> = {}): SettingItem =>
    ({ key, isSecret: false, hasValue: false, value: '', ...over } as SettingItem);

  const create = (settings: PlatformWhatsAppSettings, appItems: SettingItem[] = []) => {
    service = jasmine.createSpyObj('PlatformWhatsAppSettingsService', ['get', 'save', 'test', 'setActiveMode', 'getSecretHealth']);
    service.getSecretHealth.and.returnValue(of({ unreadableCount: 0, unreadableKeys: [], keysFolderInsideApp: false, message: '' }));
    service.get.and.returnValue(of(settings));
    service.save.and.callFake(() => of(settings));
    notify = jasmine.createSpyObj('NotificationService', ['success', 'error', 'info']);

    TestBed.configureTestingModule({
      declarations: [PlatformWhatsAppSettingsComponent],
      imports: [SharedModule, NoopAnimationsModule],
      providers: [
        { provide: PlatformWhatsAppSettingsService, useValue: service },
        { provide: NotificationService, useValue: notify },
        { provide: SettingsService, useValue: { getCategory: () => of({ category: 'WhatsApp', items: appItems }), update: () => of(undefined) } },
      ],
    });

    const fixture = TestBed.createComponent(PlatformWhatsAppSettingsComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, text: () => (fixture.nativeElement as HTMLElement).textContent ?? '' };
  };

  it('loads what is stored and shows the token only as a hint', () => {
    const { component, text } = create(stored());

    expect(component.form.controls.phoneNumberId.value).toBe('123456789012345');
    expect(component.form.controls.accessToken.value).toBe('');
    expect(component.storedTokenHint).toBe('••••9876');
    expect(text()).toContain('Tenant notices can be sent on WhatsApp');
  });

  it('says plainly when no number is set up, and when it is switched off', () => {
    expect(create(stored({ isConfigured: false, hasAccessToken: false, phoneNumberId: '', canManageTemplates: false })).text()).toContain(
      'No platform WhatsApp number is set up'
    );

    TestBed.resetTestingModule();
    expect(create(stored({ isConfigured: false, enabled: false, canManageTemplates: false })).text()).toContain('switched off');
  });

  const metaSlot = (mode: 'test' | 'live', over: Partial<PlatformWhatsAppSlot> = {}): PlatformWhatsAppSlot => ({
    mode,
    phoneNumberId: '',
    whatsAppBusinessAccountId: '',
    displayPhoneNumber: '',
    hasAccessToken: false,
    accessTokenHint: null,
    hasAppSecret: false,
    appSecretHint: null,
    isSaved: false,
    metaAppId: '',
    hasMetaAppSecret: false,
    metaAppSecretHint: null,
    embeddedSignupConfigId: '',
    hasWebhookVerifyToken: false,
    webhookVerifyTokenHint: null,
    isMetaAppSaved: false,
    ...over,
  });

  it('names what is still missing in the Meta app of the mode in use for tenants to use Connect with Meta', () => {
    const test = metaSlot('test', { metaAppId: '123456', hasMetaAppSecret: true });
    const { component, text } = create(stored({ activeMode: 'test', test, live: metaSlot('live') }));

    expect(component.signupMissing).toEqual(['Embedded Signup config id']);
    expect(text()).toContain('switched off for tenants');
    expect(text()).toContain('Embedded Signup config id');
  });

  it('says Connect with Meta is available once app id, secret and config id are all saved in the mode in use', () => {
    const test = metaSlot('test', { metaAppId: '123456', hasMetaAppSecret: true, embeddedSignupConfigId: '456789', isMetaAppSaved: true });
    const { component, text } = create(stored({ activeMode: 'test', test, live: metaSlot('live') }));

    expect(component.signupMissing).toEqual([]);
    expect(text()).toContain('is available to tenants');
  });

  it('judges Connect with Meta by the mode in use, not by the other mode', () => {
    const test = metaSlot('test', { metaAppId: '123456', hasMetaAppSecret: true, embeddedSignupConfigId: '456789', isMetaAppSaved: true });
    const { component } = create(stored({ activeMode: 'live', test, live: metaSlot('live') }));

    expect(component.signupAvailable).toBeFalse();
    expect(component.signupMissing).toEqual(['App id', 'App secret', 'Embedded Signup config id']);
  });

  it('can be switched off for tenants even when every value is saved, and saves the switch with the mode', () => {
    const test = metaSlot('test', { metaAppId: '123456', hasMetaAppSecret: true, embeddedSignupConfigId: '456789', isMetaAppSaved: true, phoneNumberId: '111111111', hasAccessToken: true, isSaved: true });
    const { component, text } = create(stored({ activeMode: 'test', test, live: metaSlot('live'), embeddedSignupEnabled: false }));

    expect(component.signupAvailable).toBeFalse();
    expect(component.form.controls.embeddedSignupEnabled.value).toBeFalse();
    expect(text()).toContain('switched off for tenants');
    expect(text()).toContain('Turned off with the switch');

    component.form.markAsDirty();
    component.save();
    expect(service.save.calls.mostRecent().args[0].embeddedSignupEnabled).toBeFalse();
  });

  it('treats a missing switch value as on', () => {
    const test = metaSlot('test', { metaAppId: '123456', hasMetaAppSecret: true, embeddedSignupConfigId: '456789', isMetaAppSaved: true });
    const { component } = create(stored({ activeMode: 'test', test, live: metaSlot('live') }));

    expect(component.signupSwitchedOn).toBeTrue();
    expect(component.signupAvailable).toBeTrue();
  });

  it('edits each mode\'s Meta app on its own and keeps stored secrets when their fields are blank', () => {
    const test = metaSlot('test', { metaAppId: '111111', hasMetaAppSecret: true, metaAppSecretHint: '••••aaaa', embeddedSignupConfigId: '555555', isMetaAppSaved: true });
    const live = metaSlot('live', { metaAppId: '222222', hasMetaAppSecret: true, metaAppSecretHint: '••••bbbb', embeddedSignupConfigId: '666666', isMetaAppSaved: true });
    const { component, text } = create(stored({ activeMode: 'test', test, live }));

    expect(text()).toContain('Meta app saved · 111111');
    expect(text()).toContain('Meta app saved · 222222');

    component.selectEditing('live');
    expect(component.form.controls.metaAppId.value).toBe('222222');
    expect(component.form.controls.embeddedSignupConfigId.value).toBe('666666');
    expect(component.form.controls.metaAppSecret.value).toBe('');
    expect(component.storedMetaSecretHint).toBe('••••bbbb');

    component.form.controls.metaAppId.setValue('777777');
    component.form.markAsDirty();
    component.save();
    expect(service.save).toHaveBeenCalledWith(
      jasmine.objectContaining({ mode: 'live', metaAppId: '777777', metaAppSecret: null, webhookVerifyToken: null, embeddedSignupConfigId: '666666' })
    );
  });

  it('will not save an app id that cannot be right', () => {
    const { component } = create(stored());
    component.form.patchValue({ metaAppId: 'my-app' });
    component.form.markAsDirty();
    component.save();
    expect(service.save).not.toHaveBeenCalled();
  });

  it('builds the one webhook address from the saved Backend URL', () => {
    const { component, text } = create({ ...stored(), backendUrl: 'https://api.aisaarthi.in', frontendUrl: 'https://login.aisaarthi.in' });

    expect(component.webhookUrl).toBe('https://api.aisaarthi.in/api/v1/webhooks/whatsapp');
    expect(text()).toContain('https://api.aisaarthi.in/api/v1/webhooks/whatsapp');
  });

  it('asks for the Backend URL instead of guessing an address', () => {
    const { component, text } = create(stored());

    expect(component.webhookUrl).toBe('');
    expect(text()).toContain('Enter the Backend URL above');
  });

  it('ignores a trailing slash and refuses an address that is not a plain https site address', () => {
    const { component } = create(stored());

    component.form.patchValue({ backendUrl: 'https://api.aisaarthi.in/' });
    expect(component.webhookUrl).toBe('https://api.aisaarthi.in/api/v1/webhooks/whatsapp');

    component.form.patchValue({ backendUrl: 'http://api.aisaarthi.in' });
    expect(component.webhookUrl).toBe('');
    component.form.patchValue({ backendUrl: 'https://api.aisaarthi.in/api/v1' });
    expect(component.webhookUrl).toBe('');
  });

  it('sends both addresses without a trailing slash when saving', () => {
    const { component } = create(stored());
    component.form.patchValue({ frontendUrl: 'https://login.aisaarthi.in/', backendUrl: 'https://api.aisaarthi.in/' });
    component.form.markAsDirty();
    component.save();
    expect(service.save).toHaveBeenCalledWith(
      jasmine.objectContaining({ frontendUrl: 'https://login.aisaarthi.in', backendUrl: 'https://api.aisaarthi.in' })
    );
  });


  it('asks for the business account id when templates cannot be managed yet', () => {
    expect(create(stored({ canManageTemplates: false, whatsAppBusinessAccountId: '' })).text()).toContain('Add the WhatsApp Business Account id');
  });

  it('keeps the stored token when its field is left blank, and clears it on request', () => {
    const { component } = create(stored());
    component.form.controls.phoneNumberId.setValue('555555555555');
    component.form.markAsDirty();

    component.save();
    expect(service.save.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ phoneNumberId: '555555555555', accessToken: null }));

    component.form.patchValue({ removeAccessToken: true, enabled: false });
    component.form.markAsDirty();
    component.save();
    expect(service.save.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ accessToken: '', enabled: false }));
  });

  it('sends a new token as typed', () => {
    const { component } = create(stored());
    component.form.patchValue({ accessToken: ' EAAB-new ' });
    component.form.markAsDirty();

    component.save();

    expect(service.save.calls.mostRecent().args[0].accessToken).toBe('EAAB-new');
  });

  it('will not save a number that cannot work', () => {
    const { component } = create(stored());
    component.form.patchValue({ phoneNumberId: '+919876543210' });
    component.form.markAsDirty();
    component.save();
    expect(service.save).not.toHaveBeenCalled();

    // Switched on with nothing behind it.
    component.form.patchValue({ phoneNumberId: '', enabled: true });
    component.save();
    expect(service.save).not.toHaveBeenCalled();
    expect(notify.error).toHaveBeenCalled();
  });

  it('tests only the saved number, to a number with a country code', () => {
    const { fixture, component, text } = create(stored());
    service.test.and.returnValue(of({ success: true, message: "Sent Meta's sample message to +919876543210." }));

    component.testTo.setValue('98765 43210');
    component.sendTest();
    expect(service.test).not.toHaveBeenCalled();

    component.testTo.setValue('+919876543210');
    component.form.markAsDirty();
    component.sendTest();
    expect(service.test).not.toHaveBeenCalled();
    expect(notify.error).toHaveBeenCalled();

    component.form.markAsPristine();
    component.sendTest();
    fixture.detectChanges();
    expect(service.test.calls.mostRecent().args[0]).toBe('+919876543210');
    expect(text()).toContain("Sent Meta's sample message");
  });

  const slot = (mode: 'test' | 'live', over: Partial<PlatformWhatsAppSlot> = {}): PlatformWhatsAppSlot => ({
    mode,
    phoneNumberId: '',
    whatsAppBusinessAccountId: '',
    displayPhoneNumber: '',
    hasAccessToken: false,
    accessTokenHint: null,
    hasAppSecret: false,
    appSecretHint: null,
    isSaved: false,
    ...over,
  });

  it('shows a saved chip per mode and edits one mode without touching the other', () => {
    const test = slot('test', { phoneNumberId: '111111111', hasAccessToken: true, accessTokenHint: '••••1111', isSaved: true });
    const live = slot('live', { phoneNumberId: '222222222', hasAccessToken: true, accessTokenHint: '••••2222', isSaved: true });
    const { component, text } = create(stored({ activeMode: 'test', test, live, phoneNumberId: '111111111' }));

    expect(text()).toContain('Number saved · 111111111');
    expect(text()).toContain('Number saved · 222222222');

    component.selectEditing('live');
    expect(component.form.controls.phoneNumberId.value).toBe('222222222');
    expect(component.storedTokenHint).toBe('••••2222');

    component.form.controls.phoneNumberId.setValue('333333333');
    component.form.markAsDirty();
    component.save();
    expect(service.save).toHaveBeenCalledWith(jasmine.objectContaining({ mode: 'live', phoneNumberId: '333333333', accessToken: null }));
  });

  it('refuses to switch the edited number while changes are unsaved', () => {
    const test = slot('test', { phoneNumberId: '111111111', hasAccessToken: true, isSaved: true });
    const { component } = create(stored({ activeMode: 'test', test, live: slot('live') }));

    component.form.controls.phoneNumberId.setValue('999999999');
    component.form.markAsDirty();
    component.selectEditing('live');

    expect(component.editingMode).toBe('test');
    expect(notify.error).toHaveBeenCalled();
  });

  it('cannot make a mode active until its number is saved, and switches to Test without asking', () => {
    const test = slot('test', { phoneNumberId: '111111111', hasAccessToken: true, isSaved: true });
    const live = slot('live', { phoneNumberId: '222222222', hasAccessToken: true, isSaved: true });
    const { component } = create(stored({ activeMode: 'live', test, live, phoneNumberId: '222222222' }));
    service.setActiveMode.and.returnValue(of(stored({ activeMode: 'test', test, live, phoneNumberId: '111111111' })));

    component.chooseActiveMode('test');
    expect(service.setActiveMode).toHaveBeenCalledWith('test');
    expect(component.activeMode).toBe('test');

    TestBed.resetTestingModule();
    const empty = create(stored({ activeMode: 'test', test, live: slot('live') }));
    expect(empty.component.modeBlocker('live')).toContain('Save the Live phone number id');
    empty.component.chooseActiveMode('live');
    expect(service.setActiveMode).not.toHaveBeenCalled();
  });

  it('warns in plain words when saved secrets can no longer be read', () => {
    const { component, fixture } = create(stored({}));
    service.getSecretHealth.and.returnValue(of({ unreadableCount: 2, unreadableKeys: ['a', 'b'], keysFolderInsideApp: true, message: 'x' }));
    component.ngOnInit();
    fixture.detectChanges();

    expect(component.secretHealth?.unreadableCount).toBe(2);
    expect(fixture.nativeElement.textContent).toContain("Some saved secrets can't be read any more");
  });
});
