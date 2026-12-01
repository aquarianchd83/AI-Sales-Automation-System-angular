import { PlatformWhatsAppSettings } from './platform-whatsapp.model';
import { TenantWhatsAppConfig } from './tenant-settings.model';
import { platformWhatsAppHeaderStatus, tenantWhatsAppHeaderStatus } from './whatsapp-header-status.model';

const config = (over: Partial<TenantWhatsAppConfig> = {}): TenantWhatsAppConfig =>
  ({ phoneNumberId: '123', isConnected: true, verifiedAtUtc: null, ...over }) as TenantWhatsAppConfig;

describe('WhatsApp header status', () => {
  it('is green only once Meta has verified the connection', () => {
    const s = tenantWhatsAppHeaderStatus(config({ verifiedAtUtc: '2026-12-01T10:00:00Z', verifiedDisplayPhoneNumber: '+91 98765 43210' }));
    expect(s.connected).toBeTrue();
    expect(s.tooltip).toBe('WhatsApp is connected (+91 98765 43210). Click to manage.');
  });

  it('says saved details are not verified yet', () => {
    const s = tenantWhatsAppHeaderStatus(config());
    expect(s.connected).toBeFalse();
    expect(s.tooltip).toContain('not verified yet');
  });

  it('shows the reason a verification failed', () => {
    const s = tenantWhatsAppHeaderStatus(config({ verificationError: 'Invalid access token.' }));
    expect(s.connected).toBeFalse();
    expect(s.tooltip).toContain('Invalid access token.');
  });

  it('says not connected when nothing is saved', () => {
    expect(tenantWhatsAppHeaderStatus(null).tooltip).toBe('WhatsApp is not connected, so messages cannot be sent. Click to connect.');
  });

  it('shows the platform number and its mode', () => {
    const s = platformWhatsAppHeaderStatus({ isConfigured: true, activeMode: 'test', displayPhoneNumber: '+1 555 139 2956' } as PlatformWhatsAppSettings);
    expect(s.connected).toBeTrue();
    expect(s.mode).toBe('test');
    expect(s.tooltip).toContain('Test number +1 555 139 2956');
  });

  it('says the platform number is not connected', () => {
    const s = platformWhatsAppHeaderStatus({ isConfigured: false } as PlatformWhatsAppSettings);
    expect(s.connected).toBeFalse();
    expect(s.route).toBe('/platform/whatsapp-settings');
  });
});
