import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { RouterTestingModule } from '@angular/router/testing';
import { Observable, of, throwError } from 'rxjs';

import { PagedResult } from '../../core/models/paged-result.model';
import { AuthService } from '../../core/services/auth.service';
import { EntitlementsStore } from '../../core/services/entitlements.store';
import { PlatformFeature } from '../../core/models/wallet.model';
import { BillingService } from '../../core/services/billing.service';
import { CampaignService } from '../../core/services/campaign.service';
import { ConversationService } from '../../core/services/conversation.service';
import { DashboardService } from '../../core/services/dashboard.service';
import { HandoffService } from '../../core/services/handoff.service';
import { PublishedKnowledgeService } from '../../core/services/published-knowledge.service';
import { LeadService } from '../../core/services/lead.service';
import { TenantSettingsService } from '../../core/services/tenant-settings.service';
import { ProviderAlertService } from '../../core/services/provider-alert.service';
import { SharedModule } from '../../shared/shared.module';
import { DashboardComponent } from './dashboard.component';
import { UnlockMoreComponent } from './unlock-more/unlock-more.component';

function page<T>(items: T[], totalCount = items.length): Observable<PagedResult<T>> {
  return of({ items, totalCount, page: 1, pageSize: Math.max(1, items.length), totalPages: 1 });
}

const STAGE_COUNTS: Record<string, number> = {
  New: 5,
  Qualifying: 4,
  Qualified: 3,
  Negotiation: 2,
  Won: 4,
  Lost: 2,
};
const BAND_COUNTS: Record<string, number> = { Hot: 6, Warm: 8, Cold: 6 };

const conversation = {
  id: 'c1',
  customerName: 'Asha Verma',
  customerPhoneNumberE164: '+911234567890',
  status: 'Open',
  summary: 'Asked about bulk pricing',
  lastMessageAt: new Date().toISOString(),
  createdAt: new Date().toISOString(),
};
const handoff = {
  id: 'h1',
  conversationId: 'c1',
  customerName: 'Ravi Kumar',
  customerPhoneNumberE164: '+919876543210',
  triggerReason: 'CustomerRequested',
  status: 'Pending',
  createdAt: new Date().toISOString(),
};
const lead = {
  id: 'l1',
  customerName: 'Meera Shah',
  customerPhoneNumberE164: '+911111111111',
  stage: 'Negotiation',
  score: 'Hot',
  scoreNumeric: 88,
  interest: 'Annual plan',
  createdAt: new Date().toISOString(),
};
const campaigns = [
  { id: 'k1', name: 'Diwali Offer', status: 'Running', audienceCount: 120, steps: [{}, {}], createdAt: new Date().toISOString() },
  { id: 'k2', name: 'Winter Draft', status: 'Draft', audienceCount: 0, steps: [], createdAt: new Date().toISOString() },
];

interface Setup {
  admin?: boolean;
  fail?: boolean;
  empty?: boolean;
  providerAlerts?: unknown[];
}

describe('DashboardComponent', () => {
  let fixture: ComponentFixture<DashboardComponent>;
  let tenantSettings: jasmine.SpyObj<TenantSettingsService>;
  let dashboard: { getCounts: jasmine.Spy };

  function create({ admin = true, fail = false, empty = false, providerAlerts = [] }: Setup = {}): string {
    const err = () => throwError(() => new Error('boom'));
    const pick = <T>(value: Observable<T>) => (fail ? err() : value);

    dashboard = {
      getCounts: jasmine.createSpy('getCounts').and.callFake(() =>
        pick(
          of({
            customers: empty ? 0 : 42,
            openConversations: empty ? 0 : 7,
            escalatedConversations: empty ? 0 : 2,
            pendingHandoffs: empty ? 0 : 3,
            templates: 0,
            demosScheduled: empty ? 0 : 5,
            totalLeads: empty ? 0 : 20,
            leadStages: empty ? {} : STAGE_COUNTS,
            leadBands: empty ? {} : BAND_COUNTS,
          })
        )
      ),
    };
    const conversations = { getPaged: () => pick(page(empty ? [] : [conversation])) };
    const handoffs = { getPaged: () => pick(page(empty ? [] : [handoff], empty ? 0 : 3)) };
    const leads = { getPaged: () => pick(empty ? page([], 0) : page([lead], 20)) };
    const campaignService = { getPaged: () => pick(page(empty ? [] : campaigns)) };
    const publishedKnowledge = { get: () => pick(of({ versions: empty ? [] : [{ id: 'v1' }] })) };
    tenantSettings = jasmine.createSpyObj('TenantSettingsService', ['getUsage', 'getWhatsAppConfig']);
    tenantSettings.getUsage.and.returnValue(
      pick(of({ messagesSentThisMonth: 900, maxMessagesPerMonth: 1000 }))
    );
    tenantSettings.getWhatsAppConfig.and.returnValue(pick(of(null)));
    const billing = { getSubscription: () => pick(of(null)) };
    const auth = {
      currentUser$: of({ fullName: 'Priya Nair', roles: [admin ? 'Admin' : 'SalesAgent'] }),
      hasAnyRole: () => admin,
    };

    TestBed.configureTestingModule({
      declarations: [DashboardComponent, UnlockMoreComponent],
      imports: [SharedModule, NoopAnimationsModule, RouterTestingModule],
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: DashboardService, useValue: dashboard },
        { provide: ConversationService, useValue: conversations },
        { provide: HandoffService, useValue: handoffs },
        { provide: LeadService, useValue: leads },
        { provide: CampaignService, useValue: campaignService },
        { provide: PublishedKnowledgeService, useValue: publishedKnowledge },
        { provide: TenantSettingsService, useValue: tenantSettings },
        { provide: BillingService, useValue: billing },
        { provide: ProviderAlertService, useValue: { getMine: () => pick(of(providerAlerts)) } },
      ],
    });

    fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('shows a Demos scheduled tile with the number of bookings, which opens the list of them', () => {
    create();

    const tile = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('a.kpi')).find((k) => (k.textContent ?? '').includes('Demos scheduled')) as HTMLAnchorElement;

    expect(tile).toBeDefined();
    expect((tile.textContent ?? '').replace(/\s+/g, ' ')).toContain('5');
    expect(tile.getAttribute('href')).toBe('/bookings');
    // Every count on the screen comes from the one counts request (the API leaves out tests and Done bookings).
    expect(dashboard.getCounts).toHaveBeenCalledTimes(1);
  });

  it('tells a tenant admin when Meta cannot send because its WhatsApp payment is not set up', () => {
    const text = create({
      providerAlerts: [
        { id: 'p1', provider: 'Meta WhatsApp', title: 'Meta cannot send WhatsApp messages: payment method is missing', firstSeenUtc: '2027-01-01T05:10:00' },
      ],
    });
    expect(text).toContain('Meta cannot send WhatsApp messages: payment method is missing');
    expect(text).toContain('See how to fix');
  });

  it('greets the user and renders every widget with data', () => {
    const text = create();

    expect(text).toContain('Priya');
    // KPIs
    expect(text).toContain('42');
    expect(text).toContain('2 escalated');
    expect(text).toContain('14'); // 20 leads - 4 won - 2 lost
    expect(text).toContain('6 hot');
    expect(text).toContain('67% win rate');
    expect(text).toContain('1 running · 0 scheduled');
    // Lists
    expect(text).toContain('Asha Verma');
    expect(text).toContain('Ravi Kumar');
    expect(text).toContain('Meera Shah');
    expect(text).toContain('Diwali Offer');
    // Pipeline + temperature
    expect(text).toContain('Negotiation');
    expect(text).toContain('scored leads');
    // Alerts
    expect(text).toContain('3 customers are waiting for a human agent.');
    expect(text).toContain('WhatsApp is not connected yet');
    expect(text).toContain("90% of this month's message quota");
    // Checklist: customers, KB article and a started campaign are done; WhatsApp + template are not.
    expect(text).toContain('3 of 5 steps complete');
    // Plan & usage
    expect(text).toContain('Plan & usage');
    expect(text).toContain('Trial');
  });

  it('hides admin-only widgets and skips their requests for a sales agent', () => {
    const text = create({ admin: false });

    expect(text).not.toContain('Plan & usage');
    expect(text).not.toContain('WhatsApp is not connected yet');
    expect(text).toContain('3 of 4 steps complete');
    expect(tenantSettings.getUsage).not.toHaveBeenCalled();
    expect(tenantSettings.getWhatsAppConfig).not.toHaveBeenCalled();
  });

  it('survives every request failing', () => {
    const text = create({ fail: true });

    expect(text).toContain('Customers');
    expect(text).toContain('—');
    expect(fixture.componentInstance.loadingOverview).toBeFalse();
    expect(fixture.componentInstance.loadingPipeline).toBeFalse();
    expect(fixture.componentInstance.loadingAccount).toBeFalse();
  });

  it('shows friendly empty states for a brand-new workspace', () => {
    const text = create({ empty: true, admin: false });

    expect(text).toContain('No conversations yet.');
    expect(text).toContain('All caught up');
    expect(text).toContain('No scored leads yet.');
    expect(text).toContain('No campaigns yet.');
    expect(text).toContain('0 of 4 steps complete');
  });

  describe('Unlock more', () => {
    const ALL: PlatformFeature[] = ['WhatsAppMessaging', 'AiConversations', 'LeadDiscovery', 'ContentStudio', 'ProductKnowledge', 'Campaigns'];
    const withPlan = (features: PlatformFeature[], setup: Setup = {}): HTMLElement => {
      create({ admin: true, ...setup });
      TestBed.inject(EntitlementsStore).set({ planCode: 'basic', planName: 'Basic', features, balance: 50, costs: [] });
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    };
    const cards = (root: HTMLElement) => Array.from(root.querySelectorAll<HTMLElement>('.unlock-card'));
    const suggestion = (root: HTMLElement) => root.querySelector('[data-testid="unlock-suggestion"] span')?.textContent?.trim() ?? null;

    it('shows one card per feature the plan lacks, each with its icon, name, benefit and a link to its preview', () => {
      const root = withPlan(['WhatsAppMessaging', 'Campaigns', 'AiConversations']);

      expect(cards(root).map((c) => c.getAttribute('data-feature'))).toEqual(['LeadDiscovery', 'ContentStudio', 'ProductKnowledge']);
      const first = cards(root)[0];
      expect(first.querySelector('.unlock-icon mat-icon')?.textContent?.trim()).toBe('travel_explore');
      expect(first.querySelector('h3')?.textContent?.trim()).toBe('Lead discovery');
      expect(first.querySelector('p')?.textContent?.trim()).toBe('Find new businesses that match the customers you sell to.');
      const link = first.querySelector('a') as HTMLAnchorElement;
      expect(link.textContent).toContain('See how it works');
      expect(link.getAttribute('href')).toBe('/premium/lead-discovery');
      // The old plain-text badges are gone.
      expect(root.querySelector('.plan-badge')).toBeNull();
    });

    it('shows nothing when the plan includes every feature', () => {
      const root = withPlan(ALL);

      expect(root.querySelector('[data-testid="unlock-more"]')).toBeNull();
    });

    it('shows nothing before the plan is known', () => {
      create();

      expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="unlock-more"]')).toBeNull();
    });

    it('shows nothing to a user who cannot upgrade the plan', () => {
      const root = withPlan(['WhatsAppMessaging'], { admin: false });

      expect(cards(root)).toEqual([]);
      expect(suggestion(root)).toBeNull();
    });

    describe('the personalised line', () => {
      it('counts the customers when campaigns are locked and there are at least 10', () => {
        const root = withPlan(['AiConversations', 'LeadDiscovery']);

        expect(suggestion(root)).toBe('You have 42 customers. Campaigns could message all of them in one go.');
        expect(root.querySelector('[data-testid="unlock-suggestion"]')?.getAttribute('href')).toBe('/premium/campaigns');
      });

      it('counts the open conversations when AI conversations are locked and at least 5 are open', () => {
        const root = withPlan(['WhatsAppMessaging', 'Campaigns', 'LeadDiscovery']);

        expect(suggestion(root)).toBe('7 conversations are open right now. The AI could answer them while your team is busy.');
      });

      it('counts the deals won when lead discovery is locked and at least 3 were won', () => {
        const root = withPlan(['WhatsAppMessaging', 'Campaigns', 'AiConversations']);

        expect(suggestion(root)).toBe('You have won 4 deals. Lead discovery could find more businesses like those customers.');
      });

      it('shows at most one line, the first rule that applies', () => {
        const root = withPlan([]);

        expect(root.querySelectorAll('[data-testid="unlock-suggestion"]').length).toBe(1);
        expect(suggestion(root)).toContain('42 customers');
      });

      it('shows nothing when the numbers are too small to back it up', () => {
        const root = withPlan([], { empty: true });

        expect(cards(root).length).toBe(6);
        expect(suggestion(root)).toBeNull();
      });

      it('shows nothing when the data could not be read', () => {
        const root = withPlan([], { fail: true });

        expect(suggestion(root)).toBeNull();
      });

      it('shows nothing when no rule is about a locked feature', () => {
        const root = withPlan(['WhatsAppMessaging', 'Campaigns', 'AiConversations', 'LeadDiscovery']);

        expect(cards(root).length).toBe(2);
        expect(suggestion(root)).toBeNull();
      });
    });
  });
});
