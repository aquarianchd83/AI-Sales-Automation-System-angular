export enum TemplateCategory {
  Marketing = 'Marketing',
  Utility = 'Utility',
  Authentication = 'Authentication',
}

export const TEMPLATE_CATEGORIES: TemplateCategory[] = [
  TemplateCategory.Marketing,
  TemplateCategory.Utility,
  TemplateCategory.Authentication,
];

export interface TemplateLanguageOption {
  code: string;
  label: string;
}

/**
 * The language codes Meta accepts for WhatsApp message templates, sorted by label. A template's
 * language must be one of these for Meta to accept the submission.
 */
export const TEMPLATE_LANGUAGES: TemplateLanguageOption[] = [
  { code: 'af', label: 'Afrikaans' },
  { code: 'sq', label: 'Albanian' },
  { code: 'ar', label: 'Arabic' },
  { code: 'az', label: 'Azerbaijani' },
  { code: 'bn', label: 'Bengali' },
  { code: 'bg', label: 'Bulgarian' },
  { code: 'ca', label: 'Catalan' },
  { code: 'zh_CN', label: 'Chinese (China)' },
  { code: 'zh_HK', label: 'Chinese (Hong Kong)' },
  { code: 'zh_TW', label: 'Chinese (Taiwan)' },
  { code: 'hr', label: 'Croatian' },
  { code: 'cs', label: 'Czech' },
  { code: 'da', label: 'Danish' },
  { code: 'nl', label: 'Dutch' },
  { code: 'en', label: 'English' },
  { code: 'en_GB', label: 'English (UK)' },
  { code: 'en_US', label: 'English (US)' },
  { code: 'et', label: 'Estonian' },
  { code: 'fil', label: 'Filipino' },
  { code: 'fi', label: 'Finnish' },
  { code: 'fr', label: 'French' },
  { code: 'ka', label: 'Georgian' },
  { code: 'de', label: 'German' },
  { code: 'el', label: 'Greek' },
  { code: 'gu', label: 'Gujarati' },
  { code: 'ha', label: 'Hausa' },
  { code: 'he', label: 'Hebrew' },
  { code: 'hi', label: 'Hindi' },
  { code: 'hu', label: 'Hungarian' },
  { code: 'id', label: 'Indonesian' },
  { code: 'ga', label: 'Irish' },
  { code: 'it', label: 'Italian' },
  { code: 'ja', label: 'Japanese' },
  { code: 'kn', label: 'Kannada' },
  { code: 'kk', label: 'Kazakh' },
  { code: 'rw_RW', label: 'Kinyarwanda' },
  { code: 'ko', label: 'Korean' },
  { code: 'ky_KG', label: 'Kyrgyz' },
  { code: 'lo', label: 'Lao' },
  { code: 'lv', label: 'Latvian' },
  { code: 'lt', label: 'Lithuanian' },
  { code: 'mk', label: 'Macedonian' },
  { code: 'ms', label: 'Malay' },
  { code: 'ml', label: 'Malayalam' },
  { code: 'mr', label: 'Marathi' },
  { code: 'nb', label: 'Norwegian' },
  { code: 'fa', label: 'Persian' },
  { code: 'pl', label: 'Polish' },
  { code: 'pt_BR', label: 'Portuguese (Brazil)' },
  { code: 'pt_PT', label: 'Portuguese (Portugal)' },
  { code: 'pa', label: 'Punjabi' },
  { code: 'ro', label: 'Romanian' },
  { code: 'ru', label: 'Russian' },
  { code: 'sr', label: 'Serbian' },
  { code: 'sk', label: 'Slovak' },
  { code: 'sl', label: 'Slovenian' },
  { code: 'es', label: 'Spanish' },
  { code: 'es_AR', label: 'Spanish (Argentina)' },
  { code: 'es_MX', label: 'Spanish (Mexico)' },
  { code: 'es_ES', label: 'Spanish (Spain)' },
  { code: 'sw', label: 'Swahili' },
  { code: 'sv', label: 'Swedish' },
  { code: 'ta', label: 'Tamil' },
  { code: 'te', label: 'Telugu' },
  { code: 'th', label: 'Thai' },
  { code: 'tr', label: 'Turkish' },
  { code: 'uk', label: 'Ukrainian' },
  { code: 'ur', label: 'Urdu' },
  { code: 'uz', label: 'Uzbek' },
  { code: 'vi', label: 'Vietnamese' },
  { code: 'zu', label: 'Zulu' },
];

/**
 * Display label for a template language code. Falls back to the raw code, since templates pulled
 * in by the Meta sync can carry a code this list doesn't know.
 */
export function templateLanguageLabel(code: string): string {
  return TEMPLATE_LANGUAGES.find((l) => l.code.toLowerCase() === code?.toLowerCase())?.label ?? code;
}

export enum WhatsAppTemplateStatus {
  Pending = 'Pending',
  Approved = 'Approved',
  Rejected = 'Rejected',
}

/** MessageTemplateDto. */
export interface MessageTemplate {
  id: string;
  name: string;
  language: string;
  category: TemplateCategory | string;
  whatsAppTemplateName: string;
  whatsAppTemplateStatus: WhatsAppTemplateStatus | string;
  bodyText: string;
  isActive: boolean;
  createdAt: string;
  /** Meta's own template id — null until the template has been created on Meta by a sync. */
  metaTemplateId: string | null;
  /** The image shown above the message (a media library file), or null. */
  headerMediaAssetId: string | null;
  /** True once Meta holds the template with an image header - from then on the image can be swapped, not added or removed. */
  headerOnMeta: boolean;
  /** Name and preview link of the attached image, so the list can show which one without another request. */
  headerImageFileName?: string | null;
  headerImageUrl?: string | null;
  headerImagePreviewUrl?: string | null;
  /** The WhatsApp account this template lives on; null until a Sync links it. */
  whatsAppBusinessAccountId?: string | null;
}

/** One WhatsApp account the tenant has templates on. The name is only known for the account connected now. */
export interface MessageTemplateAccount {
  id: string;
  name: string | null;
  isCurrent: boolean;
  templateCount: number;
}

export interface MessageTemplateAccounts {
  /** The account connected right now; null when WhatsApp is not connected. */
  currentAccountId: string | null;
  accounts: MessageTemplateAccount[];
  /** Templates on Meta from before accounts were recorded; one Sync links them. */
  unlinkedCount: number;
}

/** Account filter values: the connected account, templates not yet linked to an account, or a WhatsApp account id. */
export const TEMPLATE_ACCOUNT_CURRENT = 'current';
export const TEMPLATE_ACCOUNT_UNLINKED = 'unlinked';

export interface CreateMessageTemplateRequest {
  name: string;
  language: string;
  category: string;
  whatsAppTemplateName: string;
  bodyText: string;
  /** Optional image (JPEG or PNG, up to 5 MB) from the media library. */
  headerMediaAssetId?: string | null;
}

/**
 * UpdateMessageTemplateRequest. Language and category are optional and only accepted while the
 * template has not yet been created on Meta (metaTemplateId is null) — the API 409s a change to
 * either after that. Editing the body text, language or category of an Approved template silently
 * reverts it to Pending server-side (a content change that stayed Approved would let an
 * unreviewed message go out under an approved name).
 */
export interface UpdateMessageTemplateRequest {
  bodyText: string;
  isActive: boolean;
  language?: string;
  category?: string;
  /** Set to swap the image. */
  headerMediaAssetId?: string | null;
  /** Set to take the image off (only before the template is on Meta). */
  removeHeaderImage?: boolean;
}

export interface ReviewMessageTemplateRequest {
  status: string;
}

export function templateStatusChipClass(status: string): string {
  switch (status) {
    case WhatsAppTemplateStatus.Approved:
      return 'status-chip status-chip--opted-in';
    case WhatsAppTemplateStatus.Rejected:
      return 'status-chip status-chip--opted-out';
    default:
      return 'status-chip status-chip--pending';
  }
}

/** Everything the UI says about one template category: a one-line intro for lists, and the fuller guide
 * shown on the categories page. Meta assigns and bills by these three; the wording follows Meta's own
 * definitions, kept short and practical. */
export interface TemplateCategoryInfo {
  category: TemplateCategory;
  icon: string;
  /** Chip / accent class suffix, e.g. `marketing`. */
  tone: 'marketing' | 'utility' | 'authentication';
  /** One line, used in the template list and as the category's tooltip. */
  summary: string;
  /** Two or three sentences for the categories page. */
  description: string;
  goodFor: string[];
  examples: string[];
  notFor: string;
  /** How it counts against the tenant's WhatsApp quota, relative to the others. */
  billing: string;
}

export const TEMPLATE_CATEGORY_INFO: Record<TemplateCategory, TemplateCategoryInfo> = {
  [TemplateCategory.Marketing]: {
    category: TemplateCategory.Marketing,
    icon: 'campaign',
    tone: 'marketing',
    summary: 'Promotions, offers and announcements that aim to sell or re-engage.',
    description:
      'The catch-all category: any message that promotes a product, service or brand, or tries to bring a customer back. ' +
      'If a template mixes an update with a sales pitch, Meta treats it as Marketing. Customers must have opted in to receive it.',
    goodFor: ['Discounts and seasonal offers', 'New product or feature announcements', 'Win-back and re-engagement nudges', 'Invitations to events or sales'],
    examples: ['Hi {{FirstName}}, our festive sale is live — 20% off until Sunday!', 'We miss you, {{FirstName}}. Here is an exclusive offer just for you.'],
    notFor: 'Order updates or one-time codes — use Utility or Authentication, which are cheaper and delivered more reliably.',
    billing: 'The highest rate. One send counts as one full quota unit; the other categories use a fraction of that.',
  },
  [TemplateCategory.Utility]: {
    category: TemplateCategory.Utility,
    icon: 'receipt_long',
    tone: 'utility',
    summary: 'Updates about something the customer already asked for or did — orders, bookings, follow-ups.',
    description:
      'Specific, expected messages tied to a customer’s own action or an existing transaction. They must be relevant to that ' +
      'action and must not carry promotional content — adding a sales pitch gets the template reclassified as Marketing.',
    goodFor: ['Order, delivery and payment confirmations', 'Appointment and booking reminders', 'Account or service status changes', 'Follow-ups on a request the customer made'],
    examples: ['Hi {{FirstName}}, your order has shipped and will arrive on Friday.', 'Reminder: your appointment is tomorrow at 4 PM.'],
    notFor: 'Anything promotional. Cold outreach to a lead who has not interacted with you is Marketing, even if it is worded as an update.',
    billing: 'A lower rate than Marketing: each send uses only a fraction of a quota unit (the ratio follows the platform’s per-category prices).',
  },
  [TemplateCategory.Authentication]: {
    category: TemplateCategory.Authentication,
    icon: 'verified_user',
    tone: 'authentication',
    summary: 'One-time passcodes and identity checks — verification and login codes only.',
    description:
      'For confirming a customer’s identity: a one-time password or verification code, usually with a copy-code button. Meta fixes ' +
      'the wording and forbids extra content such as links, media or emojis, so these templates are very restricted.',
    goodFor: ['One-time passwords (OTP)', 'Sign-in and account recovery codes', 'Transaction or identity verification'],
    examples: ['{{1}} is your verification code. For your security, do not share it.'],
    notFor: 'Anything that is not a code — including welcome messages, receipts or reminders.',
    billing: 'Billed at its own rate, generally well below Marketing, so each send uses a fraction of a quota unit.',
  },
};

/** Safe lookup for a value typed `TemplateCategory | string` at the call site (MessageTemplate.category). */
export function templateCategoryInfo(category: string): TemplateCategoryInfo | null {
  return TEMPLATE_CATEGORY_INFO[category as TemplateCategory] ?? null;
}

/** TemplateSyncResultDto — POST /message-templates/sync (every template at once, Admin only). */
export interface TemplateSyncResult {
  pushCandidateCount: number;
  createdCount: number;
  updatedCount: number;
  pushFailures: { templateId: string; whatsAppTemplateName: string; errorMessage: string }[];
  remoteTemplateCount: number;
  matchedCount: number;
  statusUpdatedCount: number;
  unmatchedRemoteTemplateNames: string[];
  /** Templates the connected WhatsApp account did not have; they were sent again. */
  missingOnMetaCount?: number;
  /** False when this account has no Meta connection; nothing was checked or changed. */
  connected?: boolean;
  notConnectedReason?: string | null;
  /** Set when WhatsApp would not give its template list; nothing was changed. */
  readError?: string | null;
  /** Templates WhatsApp already had that were not in this app; they were brought in. */
  importedCount?: number;
}

/** A "Sync all" result in plain words for a non-technical user. */
export function describeTemplateSyncAll(result: TemplateSyncResult): { kind: 'success' | 'error'; message: string } {
  const plural = (n: number) => `${n} template${n === 1 ? '' : 's'}`;
  if (result.connected === false) {
    return {
      kind: 'error',
      message:
        `Templates could not be synced because WhatsApp is disconnected. ${result.notConnectedReason ?? ''} ` +
        'Connect your WhatsApp Business Account first, then click Sync all again.',
    };
  }
  if (result.readError) {
    return {
      kind: 'error',
      message: `Templates could not be synced. ${result.readError} Reconnect WhatsApp if needed, then click Sync all again. Nothing was changed.`,
    };
  }
  const done: string[] = [];
  if (result.missingOnMetaCount && result.missingOnMetaCount > 0) {
    done.push(
      `${plural(result.missingOnMetaCount)} ${result.missingOnMetaCount === 1 ? 'was' : 'were'} not found in your connected WhatsApp account, so ` +
        `${result.missingOnMetaCount === 1 ? 'it was' : 'they were'} marked "Not on Meta" and sent again for review.`,
    );
  }
  if (result.importedCount && result.importedCount > 0) {
    done.push(`${plural(result.importedCount)} imported from your WhatsApp account.`);
  }
  if (result.createdCount > 0) {
    done.push(`${plural(result.createdCount)} sent to WhatsApp for review.`);
  }
  if (result.statusUpdatedCount > 0) {
    done.push(`${plural(result.statusUpdatedCount)} got a new status from WhatsApp.`);
  }
  if (result.pushFailures.length === 0) {
    const summary = done.length ? done.join(' ') : 'Everything was already up to date.';
    return { kind: 'success', message: `All templates are synced with WhatsApp. ${summary}` };
  }
  const failures = result.pushFailures.map((f) => `• ${f.whatsAppTemplateName}: ${f.errorMessage}`);
  return {
    kind: 'error',
    message:
      `${done.length ? done.join(' ') + ' ' : ''}WhatsApp did not accept ${plural(result.pushFailures.length)}:\n` +
      `${failures.join('\n')}\nEdit these templates to fix the problem, then click Sync on their row.`,
  };
}

/** MessageTemplateSyncOneResultDto — POST /message-templates/{id}/sync. */
export interface MessageTemplateSyncOneResult {
  template: MessageTemplate;
  pushError: string | null;
}

/** A short reminder of the rules for writing and managing templates, shown on the Message Templates page.
 * Each line mirrors something the API or Meta actually enforces - keep them in step with the validators
 * (MessageTemplateValidators) and the sync (MessageTemplateService). */
export interface TemplateRuleGroup {
  title: string;
  icon: string;
  rules: string[];
}

export const TEMPLATE_RULE_GROUPS: TemplateRuleGroup[] = [
  {
    title: 'Writing a template',
    icon: 'edit_note',
    rules: [
      'WhatsApp name: lower-case letters, digits and underscores only (e.g. order_confirmation). It must be unique per language.',
      'Body: up to 2000 characters, and it cannot be empty.',
      'Placeholders: only {{FirstName}}, {{LastName}} and {{PhoneNumber}}. Each one is filled in per customer, in the order it first appears. A customer with no first name gets "there" and one with no last name gets "customer", because Meta rejects an empty value.',
      'Pick the category that matches the wording — Meta reclassifies (and bills) a template by what it actually says. See the Category guide.',
    ],
  },
  {
    title: 'Sending it to Meta',
    icon: 'cloud_upload',
    rules: [
      'A new template starts Pending and exists only in the portal until it is synced. Click Sync on its row to submit it to Meta; otherwise the hourly job does it (active templates only).',
      'Name and language are sent once; after Meta has the template they cannot be changed — create a new template instead.',
      'Meta assigns the category and may move a template to another one on review (e.g. Utility to Marketing). Sync, or Update category from Meta in the edit dialog, brings its category here.',
      'Editing the body of an Approved template sends it back to Pending for a fresh Meta review, and Meta limits how often an approved template can be edited.',
    ],
  },
  {
    title: 'Approval and use',
    icon: 'verified',
    rules: [
      'Only Meta approves a template. The portal copies its status on the hourly sync or when you click Sync; a manual Approve is refused for a template that is on Meta.',
      'A campaign step can only send an Approved, active template. Rejected, Paused or Disabled on Meta also makes it inactive here.',
      'A template used by a campaign step cannot be deleted — remove it from the step first.',
    ],
  },
];

/** What Meta accepts above a template's message: a JPEG or PNG image up to 5 MB, or an MP4 or 3GPP video up to 16 MB. */
export const TEMPLATE_IMAGE_CONTENT_TYPES = ['image/jpeg', 'image/png'];
export const TEMPLATE_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const TEMPLATE_VIDEO_CONTENT_TYPES = ['video/mp4', 'video/3gpp'];
export const TEMPLATE_VIDEO_MAX_BYTES = 16 * 1024 * 1024;
export const TEMPLATE_HEADER_ACCEPT = [...TEMPLATE_IMAGE_CONTENT_TYPES, ...TEMPLATE_VIDEO_CONTENT_TYPES].join(',');

export type TemplateHeaderKind = 'image' | 'video';

/** Whether a file of this type can go above a template as an image or a video; null when Meta takes neither. */
export function templateHeaderKind(contentType: string): TemplateHeaderKind | null {
  const type = contentType.toLowerCase();
  if (TEMPLATE_IMAGE_CONTENT_TYPES.includes(type)) {
    return 'image';
  }
  return TEMPLATE_VIDEO_CONTENT_TYPES.includes(type) ? 'video' : null;
}

/** Why Meta would refuse this file above a template, or null when it is fine. */
export function templateHeaderProblem(contentType: string, sizeBytes: number): string | null {
  const kind = templateHeaderKind(contentType);
  if (!kind) {
    return 'Only a JPEG or PNG image, or an MP4 or 3GPP video, can go above a template message.';
  }
  const limit = kind === 'video' ? TEMPLATE_VIDEO_MAX_BYTES : TEMPLATE_IMAGE_MAX_BYTES;
  return sizeBytes > limit ? `Meta allows a template ${kind} of at most ${limit / (1024 * 1024)} MB.` : null;
}

export function isUsableTemplateHeader(asset: { contentType: string; sizeBytes: number }): boolean {
  return templateHeaderProblem(asset.contentType, asset.sizeBytes) === null;
}
