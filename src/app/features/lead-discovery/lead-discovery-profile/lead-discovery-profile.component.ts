import { COMMA, ENTER } from '@angular/cdk/keycodes';
import { Component, OnInit, inject } from '@angular/core';
import { FormBuilder, FormControl, Validators } from '@angular/forms';
import { MatChipInputEvent } from '@angular/material/chips';
import { finalize } from 'rxjs/operators';

import { Campaign, CampaignStatus, campaignStatusChipClass } from '../../../core/models/campaign.model';
import {
  LEAD_DISCOVERY_CAMPAIGN_START_MODES,
  LEAD_DISCOVERY_CHECKBOX_FIELDS,
  LEAD_DISCOVERY_LIMITS,
  LeadDiscoveryProfile,
  LeadKeywordSuggestions,
  SaveLeadDiscoveryProfileRequest,
  addListEntries,
} from '../../../core/models/lead-discovery.model';
import { CityGroup, cityGroupsFor, countryName, filterCityGroups } from '../../../core/models/city-catalog';
import { CampaignService } from '../../../core/services/campaign.service';
import { LeadDiscoveryService } from '../../../core/services/lead-discovery.service';
import { NotificationService } from '../../../core/services/notification.service';
import { TenantProfileService } from '../../../core/services/tenant-profile.service';
import { EntitlementsStore } from '../../../core/services/entitlements.store';
import { USED_UP_HINT } from '../../../core/models/wallet.model';

const L = LEAD_DISCOVERY_LIMITS;

type ListKey = 'keywords' | 'locations' | 'additionalCriteria';

const LIST_OPTIONS: Record<ListKey, { maxLength: number; maxCount: number; noun: string; separator?: string }> = {
  keywords: { maxLength: L.keyword, maxCount: L.maxKeywords, noun: 'keyword', separator: ',' },
  // No separator: "Andheri West, Mumbai" is one location.
  locations: { maxLength: L.location, maxCount: L.maxLocations, noun: 'location' },
  additionalCriteria: { maxLength: L.criterion, maxCount: L.maxAdditionalCriteria, noun: 'criterion' },
};

/**
 * The tenant's lead discovery profile — what the lead-discovery job searches for, how many new leads a
 * run may add, and the rules a business must pass to be saved. Tenant Admin only.
 *
 * "Phone" and "Email" in requiredFields mean exactly what phoneRequired/emailRequired mean (see
 * LeadQualification on the backend), so they are shown only as those two switches: loading folds them
 * into the switches and saving leaves them out of requiredFields.
 */
@Component({
  selector: 'app-lead-discovery-profile',
  templateUrl: './lead-discovery-profile.component.html',
  styleUrls: ['./lead-discovery-profile.component.scss'],
})
export class LeadDiscoveryProfileComponent implements OnInit {
  readonly limits = L;
  readonly keywordSeparators = [ENTER, COMMA] as const;
  readonly locationSeparators = [ENTER] as const;
  readonly checkboxFields = LEAD_DISCOVERY_CHECKBOX_FIELDS;
  readonly campaignStatusChipClass = campaignStatusChipClass;
  readonly campaignStartModes = LEAD_DISCOVERY_CAMPAIGN_START_MODES;

  readonly form = this.fb.nonNullable.group({
    isEnabled: [false],
    targetBusinessType: ['', [Validators.required, Validators.maxLength(L.targetBusinessType)]],
    description: ['', Validators.maxLength(L.description)],
    batchSize: [25, [Validators.required, Validators.min(1), Validators.max(L.maxBatchSize)]],
    minimumLeadScore: [60, [Validators.required, Validators.min(0), Validators.max(100)]],
    phoneRequired: [true],
    emailRequired: [false],
    independentBusiness: [false],
    // Off by default, matching the backend: nothing is checked unless the tenant turns it on.
    dndCheckEnabled: [false],
    acceptsAyushmanBharat: [false],
    // Off by default, matching the backend: no SMS is sent unless the tenant turns it on.
    consentSmsEnabled: [false],
    // Off by default: no reminder is sent unless the tenant turns it on. Days are counted from the invitation.
    consentReminderEnabled: [false],
    consentReminderFirstDays: [3],
    consentReminderSecondDays: [7 as number | null],
    fields: this.fb.nonNullable.group({
      ContactPerson: [false],
      Address: [false],
      City: [false],
      State: [false],
      Website: [false],
    }),
    autoCampaignEnabled: [false],
    // Nullable (not nonNullable-coerced to ''), so "nothing picked" is unambiguous - an empty string
    // would collide with a real campaign id in mat-select's value comparison.
    sourceCampaignId: this.fb.control<string | null>(null),
    autoCampaignStartMode: ['Immediate'],
    // Native <input type="time"> value ("HH:mm") or null - nullable like sourceCampaignId, for the
    // same reason: distinguishing "nothing picked" is only needed while start mode isn't NextDayWithTime.
    autoCampaignStartTime: this.fb.control<string | null>(null),
  });

  readonly keywordInput = new FormControl('', { nonNullable: true });
  readonly locationInput = new FormControl('', { nonNullable: true });

  /** The country the business was registered in (Profile Information), which decides the cities offered. */
  countryCode: string | null = null;
  countryLabel: string | null = null;
  /** Every city of that country by state, plus anything already saved that the list lacks. Empty when the country is not
   * set or has no list - the page then falls back to typing locations in. */
  cityGroups: CityGroup[] = [];
  /** cityGroups narrowed by the search box. A plain field, recomputed when the search or the groups change: this array is
   * bound via *ngFor, so a getter returning a fresh array on every check would rebuild every option on every pass. */
  filteredCityGroups: CityGroup[] = [];
  readonly citySearch = new FormControl('', { nonNullable: true });
  /** The dropdown's own selection; `lists.locations` stays the source of truth and this mirrors it. */
  readonly locationSelect = new FormControl<string[]>([], { nonNullable: true });
  readonly criterionInput = new FormControl('', { nonNullable: true });

  lists: Record<ListKey, string[]> = { keywords: [], locations: [], additionalCriteria: [] };
  listErrors: Record<ListKey, string | null> = { keywords: null, locations: null, additionalCriteria: null };

  /** What "AI suggest" last returned; empty once added or dismissed. Nothing is added until the tenant picks. */
  suggestions: string[] = [];
  suggestionSource: LeadKeywordSuggestions['source'] | null = null;
  suggesting = false;
  /** Set when the last request came back with nothing new to offer. */
  noSuggestions = false;

  loading = true;
  loadFailed = false;
  saving = false;
  /** Set by a save attempt, so "add at least one" messages don't show before the user tries. */
  submitted = false;

  saved: LeadDiscoveryProfile | null = null;

  /** Non-Stopped campaigns this tenant can pick as an auto-campaign source, name-sorted. Only
   * existing campaigns are ever offered here - this screen never creates campaign content. */
  campaigns: Campaign[] = [];
  campaignsLoading = true;
  campaignsLoadFailed = false;

  /**
   * The picker's options: eligible (non-Stopped) campaigns, plus the currently saved source
   * campaign even if it is Stopped or missing from that list - otherwise an admin who already has
   * an ineligible source configured would see a blank picker instead of what's actually saved.
   *
   * A plain field, recomputed explicitly by refreshSourceCampaignOptions() rather than a template
   * getter: this array is bound via *ngFor, and a getter returning a brand-new array (and brand-new
   * item objects) on every change-detection pass makes NgForOf tear down and rebuild every
   * mat-option on every single check - Material's own listener churn from that then keeps
   * re-triggering change detection, which live-locks the page. Recomputing only when campaigns or
   * saved actually change keeps the reference (and the mat-options) stable in between.
   */
  sourceCampaignOptions: { id: string; name: string; status: string | null }[] = [];

  private readonly featureAccess = inject(EntitlementsStore);
  readonly usedUpHint = USED_UP_HINT;

  /** Free leads used up: the profile stays readable, changing it (or its AI helpers) needs Premium. */
  get usedUp(): boolean {
    return this.featureAccess.usedUp('LeadDiscovery') !== null;
  }

  constructor(
    private readonly fb: FormBuilder,
    private readonly leadDiscovery: LeadDiscoveryService,
    private readonly campaignService: CampaignService,
    private readonly notify: NotificationService,
    private readonly tenantProfile: TenantProfileService
  ) {
    this.citySearch.valueChanges.subscribe(() => this.refilterCities());
  }

  ngOnInit(): void {
    this.load();
    this.loadCampaigns();
    this.tenantProfile.getProfile().subscribe({
      next: (profile) => {
        this.countryCode = profile.countryCode;
        this.countryLabel = countryName(profile.countryCode);
        this.rebuildCities();
        this.businessDescription = profile.businessDescription?.trim() ?? '';
        this.industry = profile.industry ?? null;
        this.industrySubcategory = profile.industrySubcategory ?? null;
        this.prefillDescription();
      },
      error: () => undefined, // no country: locations are typed in instead
    });
  }

  /** The business profile's description: the starting point for this search's description until the tenant writes their own. */
  private businessDescription = '';

  private industry: string | null = null;
  private industrySubcategory: string | null = null;

  /** True while "Polish Content using AI" is waiting for the rewrite. */
  polishing = false;

  /** "Polish Content using AI": the description is replaced with a cleaner version of itself (kept within its limit). */
  polishDescription(): void {
    const control = this.form.controls.description;
    const text = control.value.trim();
    if (!text || this.polishing) {
      return;
    }
    this.polishing = true;
    this.tenantProfile
      .refineDescription({ description: text, industry: this.industry, industrySubcategory: this.industrySubcategory })
      .pipe(finalize(() => (this.polishing = false)))
      .subscribe({
        next: (result) => {
          control.setValue(result.description.slice(0, L.description));
          control.markAsDirty();
          this.notify.success(result.source === 'AI' ? 'Description polished.' : 'Description tidied - AI was not available.');
        },
        error: () => undefined, // the error interceptor shows why
      });
  }

  private prefillDescription(): void {
    const control = this.form.controls.description;
    if (this.businessDescription && !this.saved?.description?.trim() && !control.value.trim()) {
      control.setValue(this.businessDescription.slice(0, L.description));
    }
  }

  /** The dropdown is used once the country is known and has cities. */
  get usesCityList(): boolean {
    return this.cityGroups.length > 0;
  }

  get locationsAtLimit(): boolean {
    return this.lists.locations.length >= L.maxLocations;
  }

  isLocationSelected(value: string): boolean {
    return this.lists.locations.includes(value);
  }

  /** The dropdown's selection changed: several cities can be ticked at once. */
  onLocationsChosen(values: string[]): void {
    this.lists = { ...this.lists, locations: values.slice(0, L.maxLocations) };
    this.listErrors = { ...this.listErrors, locations: null };
  }

  /** Searching inside the dropdown must not trigger the select's own type-ahead or close it. */
  stopKeys(event: Event): void {
    event.stopPropagation();
  }

  onCityPanel(open: boolean): void {
    if (!open) {
      this.citySearch.setValue('');
    }
  }

  private rebuildCities(): void {
    this.cityGroups = cityGroupsFor(this.countryCode, this.lists.locations);
    this.refilterCities();
    this.locationSelect.setValue([...this.lists.locations], { emitEvent: false });
  }

  private refilterCities(): void {
    this.filteredCityGroups = filterCityGroups(this.cityGroups, this.citySearch.value);
  }

  load(): void {
    this.loading = true;
    this.loadFailed = false;
    this.leadDiscovery.getProfile().subscribe({
      next: (profile) => {
        this.apply(profile);
        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.loadFailed = true;
      },
    });
  }

  loadCampaigns(): void {
    this.campaignsLoading = true;
    this.campaignsLoadFailed = false;
    // A flat, generously-sized page rather than a search-as-you-type picker - existing campaigns
    // are typically few, and this keeps the picker a plain dropdown like every other field here.
    this.campaignService.getPaged({ page: 1, pageSize: 100 }).subscribe({
      next: (result) => {
        this.campaigns = result.items
          .filter((c) => c.status !== CampaignStatus.Stopped)
          .sort((a, b) => a.name.localeCompare(b.name));
        this.campaignsLoading = false;
        this.refreshSourceCampaignOptions();
      },
      error: () => {
        this.campaignsLoading = false;
        this.campaignsLoadFailed = true;
      },
    });
  }

  private refreshSourceCampaignOptions(): void {
    const options: { id: string; name: string; status: string | null }[] = this.campaigns.map((c) => ({
      id: c.id,
      name: c.name,
      status: c.status as string,
    }));
    const savedId = this.saved?.sourceCampaignId;
    if (savedId && !options.some((o) => o.id === savedId)) {
      options.push({ id: savedId, name: this.saved!.sourceCampaignName ?? '(deleted campaign)', status: this.saved!.sourceCampaignStatus });
    }
    this.sourceCampaignOptions = options;
  }

  /** True once the selected source campaign is known not to be eligible (Stopped, or no longer
   * exists) - the UI's "pick another campaign" validation, checked against the actually-eligible
   * `campaigns` list rather than the display-only sourceCampaignOptions above. */
  get sourceCampaignIneligible(): boolean {
    const id = this.form.controls.sourceCampaignId.value;
    if (!this.form.controls.autoCampaignEnabled.value || !id) {
      return false;
    }
    return !this.campaigns.some((c) => c.id === id);
  }

  /** The picked source campaign's status, for the small status chip next to the picker - looked up
   * from sourceCampaignOptions so it works for the "currently saved but ineligible" entry too. */
  sourceCampaignStatusOf(id: string): string | null {
    return this.sourceCampaignOptions.find((o) => o.id === id)?.status ?? null;
  }

  /** Not gated by `submitted` like keywordsMissing/locationsMissing - this is one toggle plus one
   * picker, so feedback the moment auto campaign is turned on without a selection is clearer than
   * waiting for a save attempt. */
  get sourceCampaignMissing(): boolean {
    return this.form.controls.autoCampaignEnabled.value && !this.form.controls.sourceCampaignId.value;
  }

  /** How many days a customer has to answer the consent SMS: 14, or the Auto-Campaign's own length when that is shorter. */
  get consentWindowDays(): number {
    return this.saved?.consentWindowDays ?? 14;
  }

  /** The days a reminder can be set to: from 1 to the day before the consent link closes. */
  get reminderDays(): number[] {
    return Array.from({ length: Math.max(this.consentWindowDays - 1, 1) }, (_, i) => i + 1);
  }

  /** The second reminder can only come after the first. */
  get secondReminderDays(): number[] {
    return this.reminderDays.filter((d) => d > this.form.controls.consentReminderFirstDays.value);
  }

  /** Reminders are on but a day falls outside the days the consent link is open - never saved, never sent. */
  get reminderDaysInvalid(): boolean {
    const v = this.form.getRawValue();
    if (!v.consentSmsEnabled || !v.consentReminderEnabled) {
      return false;
    }
    const max = this.consentWindowDays - 1;
    const second = v.consentReminderSecondDays;
    return v.consentReminderFirstDays < 1 || v.consentReminderFirstDays > max || (second != null && (second <= v.consentReminderFirstDays || second > max));
  }

  /** Moving the first reminder to or past the second drops the second, so the pair never contradicts itself. */
  onFirstReminderChange(): void {
    const first = this.form.controls.consentReminderFirstDays.value;
    const second = this.form.controls.consentReminderSecondDays.value;
    if (second != null && second <= first) {
      this.form.controls.consentReminderSecondDays.setValue(null);
    }
  }

  /** The consent SMS is texted to the customers an Auto-Campaign takes, so with it on and no Auto-Campaign nothing is ever sent. Shown the
   * moment the two are in that state, rather than after a run that sent nothing. */
  get consentSmsWithoutCampaign(): boolean {
    return this.form.controls.consentSmsEnabled.value && !this.form.controls.autoCampaignEnabled.value;
  }

  /** Same gating as sourceCampaignMissing - one field, so feedback the moment it's needed rather than
   * waiting for a save attempt. */
  get startTimeMissing(): boolean {
    return (
      this.form.controls.autoCampaignEnabled.value &&
      this.form.controls.autoCampaignStartMode.value === 'NextDayWithTime' &&
      !this.form.controls.autoCampaignStartTime.value
    );
  }

  /** The most the batch size field accepts: the plan's cap when there is one, never above the API's own. */
  get batchLimit(): number {
    const plan = this.saved?.planMaxBatchSize;
    return plan == null ? L.maxBatchSize : Math.min(plan, L.maxBatchSize);
  }

  /** A plan with a per-run cap of 0 doesn't include lead discovery at all. */
  get planExcludesDiscovery(): boolean {
    return this.saved?.planMaxBatchSize === 0;
  }

  get hasChanges(): boolean {
    if (this.form.dirty) {
      return true;
    }
    const saved = this.saved;
    return (
      !!saved &&
      (!sameList(this.lists.keywords, saved.keywords) ||
        !sameList(this.lists.locations, saved.locations) ||
        !sameList(this.lists.additionalCriteria, saved.additionalCriteria))
    );
  }

  get keywordsMissing(): boolean {
    return this.submitted && !this.lists.keywords.length;
  }

  get locationsMissing(): boolean {
    return this.submitted && !this.lists.locations.length;
  }

  /** One sentence describing what a run will do, for the side card. */
  get summary(): string {
    const v = this.form.getRawValue();
    const type = v.targetBusinessType.trim() || 'businesses';
    const where = this.lists.locations.length
      ? ` in ${this.lists.locations.slice(0, 2).join(' and ')}${this.lists.locations.length > 2 ? ` and ${this.lists.locations.length - 2} more` : ''}`
      : '';
    return `Finds up to ${v.batchSize || 0} new ${type.toLowerCase()} leads per run${where}, keeping those scoring ${v.minimumLeadScore ?? 0} or more.`;
  }

  /** "AI suggest": keywords from the description and the packages sold. */
  suggestKeywords(): void {
    const description = this.form.controls.description.value.trim();
    if (!description || this.suggesting) {
      return;
    }
    this.suggesting = true;
    this.noSuggestions = false;
    this.leadDiscovery
      .suggestKeywords({
        description,
        targetBusinessType: this.form.controls.targetBusinessType.value.trim() || null,
        existing: this.lists.keywords,
      })
      .pipe(finalize(() => (this.suggesting = false)))
      .subscribe({
        next: (result) => {
          this.suggestions = result.keywords;
          this.suggestionSource = result.source;
          this.noSuggestions = result.keywords.length === 0;
        },
        error: () => undefined, // the error interceptor shows why
      });
  }

  /** Adds one suggestion the way a typed keyword is added, and takes it off the list. */
  addSuggestion(keyword: string): void {
    if (this.add('keywords', keyword)) {
      this.suggestions = this.suggestions.filter((s) => s !== keyword);
    }
  }

  addAllSuggestions(): void {
    this.add('keywords', this.suggestions.join(','));
    this.suggestions = this.suggestions.filter((s) => !this.lists.keywords.some((k) => k.toLowerCase() === s.toLowerCase()));
  }

  dismissSuggestions(): void {
    this.suggestions = [];
    this.noSuggestions = false;
  }

  addKeyword(event: MatChipInputEvent): void {
    if (this.add('keywords', event.value)) {
      event.chipInput.clear();
      this.keywordInput.setValue('');
    }
  }

  addLocation(event: MatChipInputEvent): void {
    if (this.add('locations', event.value)) {
      event.chipInput.clear();
      this.locationInput.setValue('');
    }
  }

  addCriterion(): void {
    if (this.add('additionalCriteria', this.criterionInput.value)) {
      this.criterionInput.setValue('');
    }
  }

  remove(key: ListKey, value: string): void {
    this.lists = { ...this.lists, [key]: this.lists[key].filter((v) => v !== value) };
    this.listErrors = { ...this.listErrors, [key]: null };
    if (key === 'locations') {
      this.locationSelect.setValue([...this.lists.locations], { emitEvent: false });
    }
  }

  discard(): void {
    if (this.saved) {
      this.apply(this.saved);
    }
  }

  save(): void {
    if (this.saving || !this.saved) {
      return;
    }
    this.submitted = true;
    if (
      this.form.invalid ||
      !this.lists.keywords.length ||
      !this.lists.locations.length ||
      this.sourceCampaignMissing ||
      this.sourceCampaignIneligible ||
      this.startTimeMissing ||
      this.reminderDaysInvalid
    ) {
      this.form.markAllAsTouched();
      return;
    }

    const v = this.form.getRawValue();
    const request: SaveLeadDiscoveryProfileRequest = {
      isEnabled: v.isEnabled,
      targetBusinessType: v.targetBusinessType.trim(),
      description: v.description.trim() || null,
      keywords: this.lists.keywords,
      locations: this.lists.locations,
      batchSize: v.batchSize,
      requiredFields: this.checkboxFields.filter((f) => v.fields[f.key]).map((f) => f.key),
      phoneRequired: v.phoneRequired,
      emailRequired: v.emailRequired,
      independentBusiness: v.independentBusiness,
      dndCheckEnabled: v.dndCheckEnabled,
      acceptsAyushmanBharat: v.acceptsAyushmanBharat,
      consentSmsEnabled: v.consentSmsEnabled,
      consentReminderEnabled: v.consentReminderEnabled,
      consentReminderFirstDays: v.consentReminderFirstDays,
      consentReminderSecondDays: v.consentReminderSecondDays,
      minimumLeadScore: v.minimumLeadScore,
      additionalCriteria: this.lists.additionalCriteria,
      autoCampaignEnabled: v.autoCampaignEnabled,
      // Sent as-is, even while the toggle above is off, so turning auto campaign off and back on
      // remembers the last-picked source campaign instead of forcing a re-pick every time.
      sourceCampaignId: v.sourceCampaignId,
      autoCampaignStartMode: v.autoCampaignStartMode,
      // Sent as-is, even while start mode isn't NextDayWithTime, so switching back to it remembers the
      // last-picked time. "HH:mm" from the native time input, widened to the backend's "HH:mm:ss".
      autoCampaignStartTime: v.autoCampaignStartTime ? `${v.autoCampaignStartTime}:00` : null,
    };

    this.saving = true;
    this.leadDiscovery
      .saveProfile(request)
      .pipe(finalize(() => (this.saving = false)))
      .subscribe({
        next: (profile) => {
          this.apply(profile);
          this.notify.success(profile.isEnabled ? 'Lead discovery profile saved. Discovery is on.' : 'Lead discovery profile saved.');
        },
        // ErrorInterceptor toasts validation and plan-limit errors; the edits stay on screen.
      });
  }

  /** Adds typed text to one of the lists; true when nothing was rejected, so the input can be cleared. */
  private add(key: ListKey, raw: string): boolean {
    const result = addListEntries(this.lists[key], raw, LIST_OPTIONS[key]);
    this.lists = { ...this.lists, [key]: result.values };
    this.listErrors = { ...this.listErrors, [key]: result.error };
    return !result.error;
  }

  private apply(profile: LeadDiscoveryProfile): void {
    this.saved = profile;
    this.submitted = false;
    this.refreshSourceCampaignOptions();

    const required = (key: string) => profile.requiredFields.some((f) => f.toLowerCase() === key.toLowerCase());
    this.form.reset({
      isEnabled: profile.isEnabled,
      targetBusinessType: profile.targetBusinessType ?? '',
      description: profile.description ?? '',
      batchSize: profile.batchSize,
      minimumLeadScore: profile.minimumLeadScore,
      phoneRequired: profile.phoneRequired || required('Phone'),
      emailRequired: profile.emailRequired || required('Email'),
      independentBusiness: profile.independentBusiness,
      dndCheckEnabled: profile.dndCheckEnabled ?? false,
      acceptsAyushmanBharat: profile.acceptsAyushmanBharat ?? false,
      consentSmsEnabled: profile.consentSmsEnabled ?? false,
      consentReminderEnabled: profile.consentReminderEnabled ?? false,
      consentReminderFirstDays: profile.consentReminderFirstDays ?? 3,
      consentReminderSecondDays: profile.consentReminderSecondDays === undefined ? 7 : profile.consentReminderSecondDays,
      fields: {
        ContactPerson: required('ContactPerson'),
        Address: required('Address'),
        City: required('City'),
        State: required('State'),
        Website: required('Website'),
      },
      autoCampaignEnabled: profile.autoCampaignEnabled,
      sourceCampaignId: profile.sourceCampaignId,
      autoCampaignStartMode: profile.autoCampaignStartMode,
      // Backend "HH:mm:ss" narrowed to the native time input's "HH:mm".
      autoCampaignStartTime: profile.autoCampaignStartTime?.slice(0, 5) ?? null,
    });

    const batchSize = this.form.controls.batchSize;
    batchSize.setValidators([Validators.required, Validators.min(1), Validators.max(this.batchLimit)]);
    batchSize.updateValueAndValidity();
    if (batchSize.invalid) {
      // A saved batch size above a since-lowered plan cap — show why Save won't go through.
      batchSize.markAsTouched();
    }

    this.lists = {
      keywords: [...(profile.keywords ?? [])],
      locations: [...(profile.locations ?? [])],
      additionalCriteria: [...(profile.additionalCriteria ?? [])],
    };
    this.listErrors = { keywords: null, locations: null, additionalCriteria: null };
    this.keywordInput.setValue('');
    this.locationInput.setValue('');
    this.criterionInput.setValue('');
    this.rebuildCities();
    this.prefillDescription();
  }
}

function sameList(a: string[], b: string[] | null | undefined): boolean {
  const other = b ?? [];
  return a.length === other.length && a.every((value, i) => value === other[i]);
}
