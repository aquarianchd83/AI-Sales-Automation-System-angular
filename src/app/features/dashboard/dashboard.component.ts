import { Component, OnInit } from '@angular/core';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError, map, shareReplay } from 'rxjs/operators';

import { Subscription as BillingSubscription } from '../../core/models/billing.model';
import {
  Campaign,
  CampaignStatus,
  campaignStatusChipClass,
} from '../../core/models/campaign.model';
import {
  Conversation,
  conversationStatusChipClass,
} from '../../core/models/conversation.model';
import { Handoff, HandoffStatus } from '../../core/models/handoff.model';
import {
  LEAD_STAGE_ORDER,
  Lead,
  LeadScoreBand,
  LeadStage,
  leadScoreChipClass,
  leadStageChipClass,
} from '../../core/models/lead.model';
import { PagedResult } from '../../core/models/paged-result.model';
import {
  TenantMessageUsage,
  TenantWhatsAppConfig,
} from '../../core/models/tenant-settings.model';
import { TENANT_ADMIN_ROLES, User } from '../../core/models/user.model';
import { FEATURE_PREVIEWS, featurePreviewUrl } from '../../core/models/feature-preview.model';
import { PLATFORM_FEATURES } from '../../core/models/wallet.model';
import { UnlockCard, UnlockSuggestion } from './unlock-more/unlock-more.component';
import { AuthService } from '../../core/services/auth.service';
import { BillingService } from '../../core/services/billing.service';
import { ProviderAlert, ProviderAlertService } from '../../core/services/provider-alert.service';
import { CampaignService } from '../../core/services/campaign.service';
import { ConversationService } from '../../core/services/conversation.service';
import { DashboardCounts, DashboardService } from '../../core/services/dashboard.service';
import { EntitlementsStore } from '../../core/services/entitlements.store';
import { HandoffService } from '../../core/services/handoff.service';
import { PublishedKnowledgeService } from '../../core/services/published-knowledge.service';
import { LeadService } from '../../core/services/lead.service';
import { TenantSettingsService } from '../../core/services/tenant-settings.service';

type Tone = 'teal' | 'indigo' | 'amber' | 'violet' | 'green' | 'rose' | 'blue' | 'grey';

interface Kpi {
  label: string;
  icon: string;
  tone: Tone;
  route: string;
  value: number | null;
  hint?: string;
}

interface Bar {
  label: string;
  count: number;
  /** Width relative to the largest bar (pipeline) or share of the whole (temperature). */
  percent: number;
  tone: Tone;
}

interface Alert {
  icon: string;
  tone: 'warn' | 'info';
  text: string;
  action: string;
  route: string;
}

/** Below these, the tenant's own numbers are too small to make a suggestion worth reading. */
const SUGGEST_MIN_CUSTOMERS = 10;
const SUGGEST_MIN_OPEN_CONVERSATIONS = 5;
const SUGGEST_MIN_WON_DEALS = 3;

interface ChecklistItem {
  label: string;
  hint: string;
  icon: string;
  done: boolean;
  route: string;
}

interface Overview {
  customers: number | null;
  openConversations: number | null;
  escalatedConversations: number | null;
  recentConversations: PagedResult<Conversation> | null;
  pendingHandoffs: PagedResult<Handoff> | null;
  campaigns: PagedResult<Campaign> | null;
  templates: number | null;
  /** Demos, visits and appointments customers agreed with the AI (real ones, not Test chat's). */
  demosScheduled: number | null;
  /** Versions of product knowledge the tenant has published; null when it could not be read (or the user is not an admin). */
  publishedVersions: number | null;
}

interface Pipeline {
  topLeads: PagedResult<Lead> | null;
  stages: (number | null)[];
  bands: (number | null)[];
}

interface Account {
  usage: TenantMessageUsage | null;
  whatsApp: TenantWhatsAppConfig | null;
  subscription: BillingSubscription | null;
  /** The tenant's own account problems, such as its WhatsApp payment at Meta. */
  providerAlerts: ProviderAlert[] | null;
}

const STAGE_TONES: Record<string, Tone> = {
  [LeadStage.New]: 'grey',
  [LeadStage.Qualifying]: 'blue',
  [LeadStage.Qualified]: 'teal',
  [LeadStage.Negotiation]: 'amber',
  [LeadStage.Won]: 'green',
  [LeadStage.Lost]: 'rose',
};

const BAND_ORDER: LeadScoreBand[] = [LeadScoreBand.Hot, LeadScoreBand.Warm, LeadScoreBand.Cold];

const BAND_TONES: Record<string, Tone> = {
  [LeadScoreBand.Hot]: 'rose',
  [LeadScoreBand.Warm]: 'amber',
  [LeadScoreBand.Cold]: 'blue',
};

/** The campaign list endpoint has no status filter, so running/scheduled counts are tallied from
 * one page of the most recent campaigns — the API's PagedRequest caps a page at 100. */
const CAMPAIGN_SAMPLE_SIZE = 100;

/** Quota share at which the dashboard starts warning about message usage. */
const QUOTA_WARNING_PERCENT = 80;

/**
 * The tenant home screen. Every count comes from one GET /dashboard/counts (cached on the server
 * for 30 seconds per tenant); the short lists (recent conversations, handoffs, campaigns, top
 * leads) come from the ordinary list endpoints. Requests are split into three independent groups (overview, lead pipeline, account)
 * so a slow or failing group doesn't hold the rest of the page hostage; every individual call
 * degrades to null rather than failing its group.
 */
@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss'],
})
export class DashboardComponent implements OnInit {
  readonly currentUser$: Observable<User | null> = this.auth.currentUser$;
  /** Subscription, usage and WhatsApp status endpoints are tenant-admin only. */
  readonly isTenantAdmin = this.auth.hasAnyRole(TENANT_ADMIN_ROLES);

  /**
   * "Unlock more": one card for each feature the plan lacks, linking to its preview. Only an Admin sees them - upgrading is the Admin's to do (a
   * Sales agent still finds the locked entries in the menu) - and none shows until the plan is known, so a Premium tenant never sees them flash.
   */
  readonly unlockCards$: Observable<UnlockCard[]> = this.entitlements.entitlements$.pipe(
    map((e) =>
      !e || !this.isTenantAdmin
        ? []
        : PLATFORM_FEATURES.filter((f) => !e.features.includes(f)).map((f) => ({
            feature: f,
            icon: FEATURE_PREVIEWS[f].icon,
            title: FEATURE_PREVIEWS[f].title,
            benefit: FEATURE_PREVIEWS[f].outcome,
            route: featurePreviewUrl(f),
          }))
    )
  );

  readonly greeting = greetingFor(new Date());
  readonly today = new Date();

  readonly campaignStatusChipClass = campaignStatusChipClass;
  readonly conversationStatusChipClass = conversationStatusChipClass;
  readonly leadStageChipClass = leadStageChipClass;
  readonly leadScoreChipClass = leadScoreChipClass;

  loadingOverview = true;
  loadingPipeline = true;
  loadingAccount = this.isTenantAdmin;

  kpis: Kpi[] = [];
  alerts: Alert[] = [];
  checklist: ChecklistItem[] = [];

  recentConversations: Conversation[] = [];
  pendingHandoffs: Handoff[] = [];
  recentCampaigns: Campaign[] = [];
  topLeads: Lead[] = [];

  stageBars: Bar[] = [];
  bandBars: Bar[] = [];
  bandTotal = 0;

  account: Account | null = null;
  /** null when the plan is unlimited (no plan yet) or usage couldn't be read. */
  quotaPercent: number | null = null;

  private overview: Overview | null = null;
  private pipeline: Pipeline | null = null;

  constructor(
    private readonly auth: AuthService,
    private readonly dashboard: DashboardService,
    private readonly conversations: ConversationService,
    private readonly handoffs: HandoffService,
    private readonly leads: LeadService,
    private readonly campaigns: CampaignService,
    private readonly publishedKnowledge: PublishedKnowledgeService,
    private readonly tenantSettings: TenantSettingsService,
    private readonly billing: BillingService,
    private readonly entitlements: EntitlementsStore,
    private readonly providerAlertService: ProviderAlertService
  ) {}

  ngOnInit(): void {
    // One request for every count on the screen (it used to be fourteen list calls), shared by both groups below.
    const counts$ = this.dashboard.getCounts().pipe(
      catchError(() => of(null)),
      shareReplay(1)
    );
    this.loadOverview(counts$);
    this.loadPipeline(counts$);
    if (this.isTenantAdmin) {
      this.loadAccount();
    }
  }

  firstName(user: User | null): string {
    return user?.fullName?.trim().split(/\s+/)[0] || 'there';
  }

  initials(name: string | null | undefined): string {
    const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
    return parts.length ? parts.slice(0, 2).map((p) => p[0].toUpperCase()).join('') : '#';
  }

  /** "5m ago" style. The API serializes some timestamps without a zone designator even though
   * they are stored as UTC, so a bare value is read as UTC rather than browser-local time. */
  timeAgo(value: string | null): string {
    if (!value) {
      return '—';
    }
    const hasZone = /[zZ]|[+-]\d\d:?\d\d$/.test(value);
    const date = new Date(hasZone ? value : `${value}Z`);
    const seconds = Math.max(0, Math.round((Date.now() - date.getTime()) / 1000));
    if (seconds < 60) return 'just now';
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.round(hours / 24);
    if (days < 30) return `${days}d ago`;
    return date.toLocaleDateString();
  }

  /**
   * At most one line tying a locked feature to the tenant's own numbers, from what the dashboard has already read - or null when no rule has the data
   * to back it up. The first rule that applies wins.
   */
  suggestionFor(cards: UnlockCard[]): UnlockSuggestion | null {
    const next = this.pickSuggestion(cards);
    // The template asks on every check: hand back the same object while the line is the same, so the binding stays stable.
    if (next?.text !== this.lastSuggestion?.text) {
      this.lastSuggestion = next;
    }
    return this.lastSuggestion;
  }

  private lastSuggestion: UnlockSuggestion | null = null;

  private pickSuggestion(cards: UnlockCard[]): UnlockSuggestion | null {
    const locked = new Set(cards.map((c) => c.feature));
    const o = this.overview;
    const p = this.pipeline;

    const customers = o?.customers ?? null;
    if (locked.has('Campaigns') && customers !== null && customers >= SUGGEST_MIN_CUSTOMERS) {
      return {
        text: `You have ${customers.toLocaleString()} customers. Campaigns could message all of them in one go.`,
        route: featurePreviewUrl('Campaigns'),
      };
    }

    const open = o?.openConversations ?? null;
    if (locked.has('AiConversations') && open !== null && open >= SUGGEST_MIN_OPEN_CONVERSATIONS) {
      return {
        text: `${open.toLocaleString()} conversations are open right now. The AI could answer them while your team is busy.`,
        route: featurePreviewUrl('AiConversations'),
      };
    }

    const won = p?.stages[LEAD_STAGE_ORDER.indexOf(LeadStage.Won)] ?? null;
    if (locked.has('LeadDiscovery') && won !== null && won >= SUGGEST_MIN_WON_DEALS) {
      return {
        text: `You have won ${won.toLocaleString()} deals. Lead discovery could find more businesses like those customers.`,
        route: featurePreviewUrl('LeadDiscovery'),
      };
    }

    return null;
  }

  get checklistDone(): number {
    return this.checklist.filter((item) => item.done).length;
  }

  private loadOverview(counts$: Observable<DashboardCounts | null>): void {
    forkJoin({
      counts: counts$,
      recentConversations: this.safe(this.conversations.getPaged({ page: 1, pageSize: 5 })),
      pendingHandoffs: this.safe(
        this.handoffs.getPaged({ page: 1, pageSize: 5 }, HandoffStatus.Pending)
      ),
      campaigns: this.safe(this.campaigns.getPaged({ page: 1, pageSize: CAMPAIGN_SAMPLE_SIZE })),
      publishedVersions: this.publishedKnowledge.get().pipe(
        map((o) => o.versions.length),
        catchError(() => of(null))
      ),
    }).subscribe(({ counts, ...lists }) => {
      const overview: Overview = {
        ...lists,
        customers: counts?.customers ?? null,
        openConversations: counts?.openConversations ?? null,
        escalatedConversations: counts?.escalatedConversations ?? null,
        templates: counts?.templates ?? null,
        // Still to happen or to be moved: a demo that is Done is no longer "scheduled".
        demosScheduled: counts?.demosScheduled ?? null,
      };
      this.overview = overview;
      this.recentConversations = overview.recentConversations?.items ?? [];
      this.pendingHandoffs = overview.pendingHandoffs?.items ?? [];
      this.recentCampaigns = (overview.campaigns?.items ?? []).slice(0, 5);
      this.loadingOverview = false;
      this.rebuild();
    });
  }

  private loadPipeline(counts$: Observable<DashboardCounts | null>): void {
    forkJoin({
      topLeads: this.safe(this.leads.getPaged({ page: 1, pageSize: 5 })),
      counts: counts$,
    }).subscribe(({ topLeads, counts }) => {
      const pipeline: Pipeline = {
        topLeads,
        stages: LEAD_STAGE_ORDER.map((stage) => counts?.leadStages?.[stage] ?? null),
        bands: BAND_ORDER.map((band) => counts?.leadBands?.[band] ?? null),
      };
      this.pipeline = pipeline;
      this.topLeads = pipeline.topLeads?.items ?? [];

      const stageCounts = pipeline.stages.map((n) => n ?? 0);
      const maxStage = Math.max(1, ...stageCounts);
      this.stageBars = LEAD_STAGE_ORDER.map((stage, i) => ({
        label: stage,
        count: stageCounts[i],
        percent: (stageCounts[i] / maxStage) * 100,
        tone: STAGE_TONES[stage],
      }));

      const bandCounts = pipeline.bands.map((n) => n ?? 0);
      this.bandTotal = bandCounts.reduce((sum, n) => sum + n, 0);
      this.bandBars = BAND_ORDER.map((band, i) => ({
        label: band,
        count: bandCounts[i],
        percent: this.bandTotal ? (bandCounts[i] / this.bandTotal) * 100 : 0,
        tone: BAND_TONES[band],
      }));

      this.loadingPipeline = false;
      this.rebuild();
    });
  }

  private loadAccount(): void {
    forkJoin({
      usage: this.safe(this.tenantSettings.getUsage()),
      whatsApp: this.safe(this.tenantSettings.getWhatsAppConfig()),
      subscription: this.safe(this.billing.getSubscription()),
      providerAlerts: this.safe(this.providerAlertService.getMine()),
    }).subscribe((account) => {
      this.account = account;
      const usage = account.usage;
      this.quotaPercent =
        usage && usage.maxMessagesPerMonth
          ? Math.min(100, (usage.messagesSentThisMonth / usage.maxMessagesPerMonth) * 100)
          : null;
      this.loadingAccount = false;
      this.rebuild();
    });
  }

  /** Recomputes everything derived from more than one request group, as each group lands. */
  private rebuild(): void {
    const o = this.overview;
    const p = this.pipeline;
    const stage = (s: LeadStage) => p?.stages[LEAD_STAGE_ORDER.indexOf(s)] ?? null;

    const totalLeads = p?.topLeads?.totalCount ?? null;
    const won = stage(LeadStage.Won);
    const lost = stage(LeadStage.Lost);
    const activeLeads =
      totalLeads !== null && won !== null && lost !== null ? totalLeads - won - lost : null;
    const closed = (won ?? 0) + (lost ?? 0);
    const hot = p?.bands[BAND_ORDER.indexOf(LeadScoreBand.Hot)] ?? null;

    const campaignItems = o?.campaigns?.items ?? [];
    const countStatus = (s: CampaignStatus) => campaignItems.filter((c) => c.status === s).length;

    this.kpis = [
      {
        label: 'Customers',
        icon: 'groups',
        tone: 'teal',
        route: '/customers',
        value: o?.customers ?? null,
      },
      {
        label: 'Open conversations',
        icon: 'forum',
        tone: 'indigo',
        route: '/conversations',
        value: o?.openConversations ?? null,
        hint: o?.escalatedConversations ? `${o.escalatedConversations} escalated` : undefined,
      },
      {
        label: 'Waiting for an agent',
        icon: 'support_agent',
        tone: 'amber',
        route: '/handoffs',
        value: o?.pendingHandoffs?.totalCount ?? null,
      },
      {
        label: 'Active leads',
        icon: 'insights',
        tone: 'violet',
        route: '/leads',
        value: activeLeads,
        hint: hot ? `${hot} hot` : undefined,
      },
      {
        label: 'Deals won',
        icon: 'emoji_events',
        tone: 'green',
        route: '/leads',
        value: won,
        hint: closed ? `${Math.round(((won ?? 0) / closed) * 100)}% win rate` : undefined,
      },
      {
        // What customers agreed with the AI. Opens the list, where each one is with who, when and what to cover.
        label: 'Demos scheduled',
        icon: 'event_available',
        tone: 'blue',
        route: '/bookings',
        value: o?.demosScheduled ?? null,
      },
      {
        label: 'Campaigns',
        icon: 'campaign',
        tone: 'rose',
        route: '/campaigns',
        value: o?.campaigns?.totalCount ?? null,
        hint: o?.campaigns
          ? `${countStatus(CampaignStatus.Running)} running · ${countStatus(CampaignStatus.Scheduled)} scheduled`
          : undefined,
      },
    ];

    this.alerts = this.buildAlerts();
    this.checklist = this.buildChecklist();
  }

  private buildAlerts(): Alert[] {
    const alerts: Alert[] = [];
    const pending = this.overview?.pendingHandoffs?.totalCount ?? 0;
    if (pending > 0) {
      alerts.push({
        icon: 'support_agent',
        tone: 'warn',
        text: `${pending} ${pending === 1 ? 'customer is' : 'customers are'} waiting for a human agent.`,
        action: 'Open handoffs',
        route: '/handoffs',
      });
    }
    if (this.account) {
      // Meta refused to send because the tenant's own WhatsApp payment is not set up: only the tenant can fix it, so it comes first.
      for (const alert of this.account.providerAlerts ?? []) {
        alerts.unshift({
          icon: 'warning_amber',
          tone: 'warn',
          text: `${alert.title}. Your campaign and inbox messages are not going out until this is fixed. First seen ${new Date(
            alert.firstSeenUtc.endsWith('Z') ? alert.firstSeenUtc : alert.firstSeenUtc + 'Z'
          ).toLocaleString()}.`,
          action: 'See how to fix',
          route: '/tenant-settings',
        });
      }
      if (!this.account.whatsApp?.isConnected) {
        alerts.push({
          icon: 'link_off',
          tone: 'warn',
          text: 'WhatsApp is not connected yet — campaigns and replies cannot be sent.',
          action: 'View status',
          route: '/tenant-settings',
        });
      }
      if (this.quotaPercent !== null && this.quotaPercent >= QUOTA_WARNING_PERCENT) {
        alerts.push({
          icon: 'data_usage',
          tone: this.quotaPercent >= 100 ? 'warn' : 'info',
          text: `You have used ${Math.round(this.quotaPercent)}% of this month's message quota.`,
          action: 'See plans',
          route: '/billing',
        });
      }
    }
    return alerts;
  }

  /** Onboarding steps for a new workspace; the card hides itself once every step is done, and
   * stays hidden until the overview group has loaded so it doesn't flash for established tenants. */
  private buildChecklist(): ChecklistItem[] {
    const o = this.overview;
    if (!o) {
      return [];
    }
    const items: ChecklistItem[] = [];
    if (this.isTenantAdmin) {
      if (!this.account) {
        return [];
      }
      items.push({
        label: 'Connect WhatsApp',
        hint: 'Your platform administrator links your WhatsApp Business number.',
        icon: 'cloud_sync',
        done: !!this.account.whatsApp?.isConnected,
        route: '/tenant-settings',
      });
    }
    items.push(
      {
        label: 'Add your customers',
        hint: 'Import a CSV or add contacts one by one.',
        icon: 'group_add',
        done: (o.customers ?? 0) > 0,
        route: '/customers',
      },
      {
        label: 'Create a message template',
        hint: 'Approved templates let you message customers any time.',
        icon: 'forum',
        done: (o.templates ?? 0) > 0,
        route: '/message-templates',
      },
      {
        label: 'Teach the AI about your business',
        hint: 'Add your documents or website, approve the answers, and publish them for the AI to use.',
        icon: 'menu_book',
        done: (o.publishedVersions ?? 0) > 0,
        route: '/product-knowledge/sources',
      },
      {
        label: 'Launch your first campaign',
        hint: 'Reach opted-in customers with a message sequence.',
        icon: 'rocket_launch',
        done: (o.campaigns?.items ?? []).some((c) => c.status !== CampaignStatus.Draft),
        route: '/campaigns',
      }
    );
    return items.some((item) => !item.done) ? items : [];
  }

  private safe<T>(source: Observable<T>): Observable<T | null> {
    return source.pipe(catchError(() => of(null)));
  }
}

function greetingFor(now: Date): string {
  const hour = now.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}
