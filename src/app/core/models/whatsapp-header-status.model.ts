import { PlatformWhatsAppSettings } from './platform-whatsapp.model';
import { TenantWhatsAppConfig, isWhatsAppVerified } from './tenant-settings.model';

/** What the WhatsApp icon in the top bar shows. */
export interface WhatsAppHeaderStatus {
  connected: boolean;
  /** Plain-words hover text. */
  tooltip: string;
  /** Where a click goes: the page that sets WhatsApp up. */
  route: string;
  /** TEST or LIVE, platform console only. */
  mode: 'test' | 'live' | null;
}

/** A business is "connected" only once Meta has confirmed its details (the Verify step); saved but unverified is explained, not shown green. */
export function tenantWhatsAppHeaderStatus(config: TenantWhatsAppConfig | null): WhatsAppHeaderStatus {
  const route = '/tenant-settings';
  if (isWhatsAppVerified(config)) {
    const number = config?.verifiedDisplayPhoneNumber || config?.phoneNumberId;
    return { connected: true, mode: null, route, tooltip: `WhatsApp is connected${number ? ` (${number})` : ''}. Click to manage.` };
  }
  if (config?.isConnected) {
    return {
      connected: false,
      mode: null,
      route,
      tooltip: config.verificationError
        ? `WhatsApp is not working: ${config.verificationError} Click to fix.`
        : 'WhatsApp details are saved but not verified yet, so messages cannot be sent. Click to verify.',
    };
  }
  return { connected: false, mode: null, route, tooltip: 'WhatsApp is not connected, so messages cannot be sent. Click to connect.' };
}

/** The platform number used for notices to businesses. */
export function platformWhatsAppHeaderStatus(settings: PlatformWhatsAppSettings): WhatsAppHeaderStatus {
  const route = '/platform/whatsapp-settings';
  const mode = settings.activeMode ?? null;
  if (settings.isConfigured) {
    const modeWord = mode === 'live' ? 'Live' : mode === 'test' ? 'Test' : '';
    const number = settings.displayPhoneNumber || settings.phoneNumberId;
    return {
      connected: true,
      mode,
      route,
      tooltip: `Platform WhatsApp is connected (${modeWord ? modeWord + ' number ' : ''}${number}). Click to manage.`,
    };
  }
  return {
    connected: false,
    mode,
    route,
    tooltip: 'Platform WhatsApp is not connected, so notices to businesses cannot be sent. Click to fix.',
  };
}
