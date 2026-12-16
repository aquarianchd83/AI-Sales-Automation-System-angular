import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';

import { Campaign, CampaignReadiness } from '../../../core/models/campaign.model';
import { SharedModule } from '../../../shared/shared.module';
import { CampaignReadinessComponent } from './campaign-readiness.component';

function campaign(status: string, readiness: CampaignReadiness | null): Campaign {
  return {
    id: 'c1',
    name: 'Diwali',
    description: null,
    status,
    scheduledStartAt: '2026-12-16T11:30:00Z',
    createdBy: 'u1',
    startedAt: null,
    stoppedAt: null,
    audienceCount: 3,
    steps: [],
    createdAt: '2026-12-16T09:30:00Z',
    readiness,
  };
}

const ready: CampaignReadiness = {
  isReady: true,
  startMissed: false,
  jobNextRunAtUtc: null,
  issues: [],
  checks: [{ code: 'Job', label: 'Background job running', passed: true }],
};

const jobOff: CampaignReadiness = {
  isReady: false,
  startMissed: false,
  jobNextRunAtUtc: null,
  issues: [
    {
      code: 'JobOff',
      message: 'The background job that sends campaigns is off, so this campaign will not start by itself at its start time.',
      suggestion: 'Turn the job on. Or keep the campaign and start it by hand later.',
      action: { code: 'TurnJobOn', label: 'Turn job on' },
    },
  ],
  checks: [{ code: 'Job', label: 'Background job running', passed: false, detail: 'Job is off' }],
};

describe('CampaignReadinessComponent', () => {
  let fixture: ComponentFixture<CampaignReadinessComponent>;
  let component: CampaignReadinessComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [CampaignReadinessComponent],
      imports: [SharedModule, HttpClientTestingModule, NoopAnimationsModule],
    }).compileComponents();
    fixture = TestBed.createComponent(CampaignReadinessComponent);
    component = fixture.componentInstance;
  });

  function show(c: Campaign, mode: 'cell' | 'panel' = 'cell'): HTMLElement {
    component.campaign = c;
    component.mode = mode;
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  it('shows a green tick when everything is in place', () => {
    const el = show(campaign('Scheduled', ready));
    expect(el.querySelector('[data-testid="campaign-ready"] .tick')).toBeTruthy();
    expect(el.textContent).toContain('Ready. Starts by itself');
    expect(el.querySelector('[data-testid="campaign-not-ready"]')).toBeNull();
  });

  it('shows the reason in plain words with the fix button when the job is off', () => {
    const el = show(campaign('Scheduled', jobOff));
    expect(el.textContent).toContain('will not start by itself');
    const buttons = Array.from(el.querySelectorAll('button')).map((b) => b.textContent!.trim());
    expect(buttons).toEqual(['Turn job on', 'Change schedule', 'Start by hand']);
  });

  it('emits the action code of the pressed button', () => {
    const codes: string[] = [];
    component.action.subscribe((code: string) => codes.push(code));
    const el = show(campaign('Scheduled', jobOff));
    (el.querySelector('button') as HTMLButtonElement).click();
    expect(codes).toEqual(['TurnJobOn']);
  });

  it('offers "Start now" for a missed start', () => {
    const missed: CampaignReadiness = {
      ...jobOff,
      startMissed: true,
      issues: [
        {
          code: 'StartMissed',
          message: 'The start time passed before the campaign could start.',
          suggestion: 'Start it now, or pick a new start time.',
          action: { code: 'StartNow', label: 'Start now' },
        },
      ],
    };
    const el = show(campaign('Scheduled', missed));
    expect(Array.from(el.querySelectorAll('button')).map((b) => b.textContent!.trim())).toEqual(['Start now', 'Change schedule']);
  });

  it('shows only the first reason in the grid cell and all of them in the panel', () => {
    const two: CampaignReadiness = {
      ...jobOff,
      issues: [
        ...jobOff.issues,
        { code: 'NoAudience', message: 'There is nobody to message.', suggestion: 'Add customers.', action: { code: 'AddCustomers', label: 'Add customers' } },
      ],
    };
    const cell = show(campaign('Draft', two));
    expect(cell.textContent).not.toContain('There is nobody to message.');
    expect(cell.textContent).toContain('+ 1 more');

    const panel = show(campaign('Draft', two), 'panel');
    expect(panel.textContent).toContain('There is nobody to message.');
  });

  it('shows a dash for a campaign with no readiness answer (finished or stopped)', () => {
    const el = show(campaign('Completed', null));
    expect(el.textContent!.trim()).toBe('—');
  });

  it('lists every check, passed or not, for the hover text', () => {
    show(campaign('Scheduled', jobOff));
    expect(component.checksTooltip).toBe('✗ Background job running (Job is off)');
  });
});
