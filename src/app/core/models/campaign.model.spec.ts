import {
  CampaignCustomerStatus,
  CampaignStatus,
  campaignEndDate,
  canDeleteCampaign,
  canRetireCampaign,
  canForceNextStep,
  canPauseCampaign,
  canResumeCampaign,
  canStartCampaign,
  canStopCampaign,
  formatStepTypeName,
  isAwaitingNextStep,
  isLastStep,
  nextStepNumber,
  parseStepTypeName,
  isStartMissed,
  scheduledStartToFormValues,
  toScheduledStartAtRequest,
  CAMPAIGN_CUSTOMER_STATUS_DESCRIPTIONS,
  CAMPAIGN_CUSTOMER_STATUS_ORDER,
  campaignCustomerStatusChipClass,
} from './campaign.model';

/**
 * These mirror CampaignStepTypeName (formatStepTypeName/parseStepTypeName) and
 * CampaignService's sequential-attach/removal rules (nextStepNumber/isLastStep) on the
 * backend — pinned here so a change to the backend's rule shows up as a failing test,
 * not a silent 400/409 in the UI.
 */
describe('formatStepTypeName', () => {
  it('names position 0 Initial', () => {
    expect(formatStepTypeName(0)).toBe('Initial');
  });

  it('names later positions FollowUp{N}', () => {
    expect(formatStepTypeName(1)).toBe('FollowUp1');
    expect(formatStepTypeName(4)).toBe('FollowUp4');
    expect(formatStepTypeName(27)).toBe('FollowUp27');
  });
});

describe('parseStepTypeName', () => {
  it('parses Initial (any case) to 0', () => {
    expect(parseStepTypeName('Initial')).toBe(0);
    expect(parseStepTypeName('initial')).toBe(0);
  });

  it('parses FollowUp{N} (any case) to N', () => {
    expect(parseStepTypeName('FollowUp1')).toBe(1);
    expect(parseStepTypeName('followup27')).toBe(27);
  });

  it('rejects FollowUp0 and FollowUp with no number', () => {
    expect(parseStepTypeName('FollowUp0')).toBeNull();
    expect(parseStepTypeName('FollowUp')).toBeNull();
  });

  it('rejects anything else', () => {
    expect(parseStepTypeName('Whenever')).toBeNull();
    expect(parseStepTypeName('')).toBeNull();
  });
});

describe('nextStepNumber', () => {
  it('is 0 (Initial) for an empty campaign', () => {
    expect(nextStepNumber([])).toBe(0);
  });

  it('is one past the highest existing step, with no upper bound', () => {
    expect(nextStepNumber([{ stepNumber: 0 }])).toBe(1);
    expect(nextStepNumber([{ stepNumber: 0 }, { stepNumber: 1 }, { stepNumber: 2 }])).toBe(3);
    expect(nextStepNumber([{ stepNumber: 0 }, { stepNumber: 50 }])).toBe(51);
  });
});

describe('isLastStep', () => {
  it('is true for the only step', () => {
    expect(isLastStep(0, [0])).toBeTrue();
  });

  it('is true for the highest-numbered step among several', () => {
    expect(isLastStep(2, [0, 1, 2])).toBeTrue();
  });

  it('is false when a later step exists', () => {
    expect(isLastStep(1, [0, 1, 2])).toBeFalse();
  });
});

/**
 * Mirror CampaignService's RequireStatus calls in StartAsync/PauseAsync/StopAsync
 * (ResumeAsync is an alias for StartAsync) — pinned so a backend transition-rule change
 * shows up here instead of as a silent 409 behind a button the UI still offers.
 */
/**
 * A start time is picked on the business's clock (the date picker's day plus an "HH:mm") and sent as the real UTC instant with a
 * trailing Z - whatever timezone the browser itself is in.
 */
describe('toScheduledStartAtRequest', () => {
  it('turns 5:00 PM in India into 11:30 UTC', () => {
    const pickedDay = new Date(2026, 11, 16); // the calendar day the person picked
    expect(toScheduledStartAtRequest(pickedDay, '17:00', 'Asia/Kolkata')).toBe('2026-12-16T11:30:00.000Z');
  });

  it('follows the business timezone, not the browser one', () => {
    const pickedDay = new Date(2026, 11, 16);
    expect(toScheduledStartAtRequest(pickedDay, '17:00', 'America/New_York')).toBe('2026-12-16T22:00:00.000Z');
    expect(toScheduledStartAtRequest(pickedDay, '17:00', 'UTC')).toBe('2026-12-16T17:00:00.000Z');
  });

  it('applies daylight saving for the chosen date', () => {
    const summer = new Date(2026, 6, 16);
    expect(toScheduledStartAtRequest(summer, '17:00', 'America/New_York')).toBe('2026-07-16T21:00:00.000Z');
  });

  it('keeps the picked calendar day even when the UTC day is different', () => {
    // 1:00 AM on 17 Dec in India is still 16 Dec in UTC.
    const pickedDay = new Date(2026, 11, 17);
    expect(toScheduledStartAtRequest(pickedDay, '01:00', 'Asia/Kolkata')).toBe('2026-12-16T19:30:00.000Z');
  });

  it('pads a single-digit hour/minute in the time argument', () => {
    expect(toScheduledStartAtRequest(new Date(2026, 7, 20), '9:5', 'UTC')).toBe('2026-08-20T09:05:00.000Z');
  });

  it("falls back to the picked date's own time when no time argument is given", () => {
    expect(toScheduledStartAtRequest(new Date(2026, 7, 20, 14, 30), undefined, 'UTC')).toBe('2026-08-20T14:30:00.000Z');
  });
});

describe('scheduledStartToFormValues', () => {
  it('reads a saved UTC time back on the business clock', () => {
    const { date, time } = scheduledStartToFormValues('2026-12-16T11:30:00Z', 'Asia/Kolkata');
    expect(time).toBe('17:00');
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2026, 11, 16]);
  });

  it('round-trips with toScheduledStartAtRequest', () => {
    const iso = '2026-12-16T19:30:00Z';
    const { date, time } = scheduledStartToFormValues(iso, 'Asia/Kolkata');
    expect(date.getDate()).toBe(17);
    expect(time).toBe('01:00');
    expect(toScheduledStartAtRequest(date, time, 'Asia/Kolkata')).toBe('2026-12-16T19:30:00.000Z');
  });
});

describe('isStartMissed', () => {
  const missed = { isReady: false, startMissed: true, jobNextRunAtUtc: null, issues: [], checks: [] };

  it('is true only for a Scheduled campaign flagged as missed', () => {
    expect(isStartMissed({ status: CampaignStatus.Scheduled, readiness: missed })).toBeTrue();
    expect(isStartMissed({ status: CampaignStatus.Draft, readiness: missed })).toBeFalse();
    expect(isStartMissed({ status: CampaignStatus.Scheduled, readiness: { ...missed, startMissed: false } })).toBeFalse();
    expect(isStartMissed({ status: CampaignStatus.Scheduled })).toBeFalse();
  });
});

describe('canDeleteCampaign', () => {
  it('is true for Draft, Stopped and Completed — DeleteAsync allows all three', () => {
    expect(canDeleteCampaign(CampaignStatus.Draft)).toBeTrue();
    expect(canDeleteCampaign(CampaignStatus.Stopped)).toBeTrue();
    expect(canDeleteCampaign(CampaignStatus.Completed)).toBeTrue();
  });

  it('is false for Scheduled, Running and Paused', () => {
    expect(canDeleteCampaign(CampaignStatus.Scheduled)).toBeFalse();
    expect(canDeleteCampaign(CampaignStatus.Running)).toBeFalse();
    expect(canDeleteCampaign(CampaignStatus.Paused)).toBeFalse();
  });
});

describe('canStartCampaign', () => {
  it('is true only for Draft', () => {
    expect(canStartCampaign(CampaignStatus.Draft)).toBeTrue();
    expect(canStartCampaign(CampaignStatus.Paused)).toBeFalse();
    expect(canStartCampaign(CampaignStatus.Stopped)).toBeFalse();
  });
});

describe('canResumeCampaign', () => {
  it('is true for Paused and Stopped — StartAsync now accepts both', () => {
    expect(canResumeCampaign(CampaignStatus.Paused)).toBeTrue();
    expect(canResumeCampaign(CampaignStatus.Stopped)).toBeTrue();
  });

  it('is false for Draft, Running, Scheduled and Completed', () => {
    expect(canResumeCampaign(CampaignStatus.Draft)).toBeFalse();
    expect(canResumeCampaign(CampaignStatus.Running)).toBeFalse();
    expect(canResumeCampaign(CampaignStatus.Scheduled)).toBeFalse();
    expect(canResumeCampaign(CampaignStatus.Completed)).toBeFalse();
  });
});

describe('canPauseCampaign', () => {
  it('is true for Running and Scheduled only', () => {
    expect(canPauseCampaign(CampaignStatus.Running)).toBeTrue();
    expect(canPauseCampaign(CampaignStatus.Scheduled)).toBeTrue();
    expect(canPauseCampaign(CampaignStatus.Paused)).toBeFalse();
    expect(canPauseCampaign(CampaignStatus.Stopped)).toBeFalse();
  });
});

describe('canStopCampaign', () => {
  it('is true for everything except Stopped and Completed', () => {
    expect(canStopCampaign(CampaignStatus.Draft)).toBeTrue();
    expect(canStopCampaign(CampaignStatus.Scheduled)).toBeTrue();
    expect(canStopCampaign(CampaignStatus.Running)).toBeTrue();
    expect(canStopCampaign(CampaignStatus.Paused)).toBeTrue();
    expect(canStopCampaign(CampaignStatus.Stopped)).toBeFalse();
    expect(canStopCampaign(CampaignStatus.Completed)).toBeFalse();
  });
});

/**
 * CampaignDto has no end-date field — this is projected client-side. Pinned against
 * CampaignSendService.ProcessOneAsync's `now.AddDays(step.DelayDaysAfterPrevious)`
 * scheduling so a backend change to that formula shows up here too.
 */
describe('campaignEndDate', () => {
  it('is null when there is no start date at all', () => {
    expect(
      campaignEndDate({
        status: CampaignStatus.Draft,
        startedAt: null,
        scheduledStartAt: null,
        stoppedAt: null,
        steps: [],
      })
    ).toBeNull();
  });

  it('is the exact StoppedAt, not an estimate, for a Stopped campaign', () => {
    const result = campaignEndDate({
      status: CampaignStatus.Stopped,
      startedAt: '2026-01-01T00:00:00Z',
      scheduledStartAt: null,
      stoppedAt: '2026-01-05T00:00:00Z',
      steps: [{ isActive: true, delayDaysAfterPrevious: 30 }],
    });
    expect(result!.isEstimate).toBeFalse();
    expect(result!.date.toISOString()).toBe('2026-01-05T00:00:00.000Z');
  });

  it('is null when a start date exists but no step has been added yet', () => {
    expect(
      campaignEndDate({
        status: CampaignStatus.Scheduled,
        startedAt: null,
        scheduledStartAt: '2026-02-01T00:00:00Z',
        stoppedAt: null,
        steps: [],
      })
    ).toBeNull();
  });

  it('is null when every step is inactive — no active step to project from', () => {
    expect(
      campaignEndDate({
        status: CampaignStatus.Running,
        startedAt: '2026-01-01T00:00:00Z',
        scheduledStartAt: null,
        stoppedAt: null,
        steps: [{ isActive: false, delayDaysAfterPrevious: 0 }],
      })
    ).toBeNull();
  });

  it('estimates from StartedAt plus the sum of active steps’ delay, preferring StartedAt over ScheduledStartAt', () => {
    const result = campaignEndDate({
      status: CampaignStatus.Running,
      startedAt: '2026-01-01T00:00:00Z',
      scheduledStartAt: '2025-01-01T00:00:00Z',
      stoppedAt: null,
      steps: [
        { isActive: true, delayDaysAfterPrevious: 0 }, // Initial
        { isActive: true, delayDaysAfterPrevious: 3 },
        { isActive: true, delayDaysAfterPrevious: 4 },
      ],
    });
    expect(result!.isEstimate).toBeTrue();
    expect(result!.date.toISOString()).toBe('2026-01-08T00:00:00.000Z');
  });

  it('falls back to ScheduledStartAt when the campaign has not started yet', () => {
    const result = campaignEndDate({
      status: CampaignStatus.Scheduled,
      startedAt: null,
      scheduledStartAt: '2026-02-01T00:00:00Z',
      stoppedAt: null,
      steps: [{ isActive: true, delayDaysAfterPrevious: 10 }],
    });
    expect(result!.date.toISOString()).toBe('2026-02-11T00:00:00.000Z');
  });

  it('excludes inactive steps from the projection', () => {
    const result = campaignEndDate({
      status: CampaignStatus.Paused,
      startedAt: '2026-01-01T00:00:00Z',
      scheduledStartAt: null,
      stoppedAt: null,
      steps: [
        { isActive: true, delayDaysAfterPrevious: 5 },
        { isActive: false, delayDaysAfterPrevious: 100 },
      ],
    });
    expect(result!.date.toISOString()).toBe('2026-01-06T00:00:00.000Z');
  });
});

describe('force next step', () => {
  it('is offered only while the campaign is Running', () => {
    expect(canForceNextStep(CampaignStatus.Running)).toBeTrue();
    for (const status of [CampaignStatus.Draft, CampaignStatus.Scheduled, CampaignStatus.Paused, CampaignStatus.Stopped, CampaignStatus.Completed]) {
      expect(canForceNextStep(status)).toBeFalse();
    }
  });

  it('acts only on customers who are Pending or awaiting a follow-up', () => {
    expect(isAwaitingNextStep(CampaignCustomerStatus.Pending)).toBeTrue();
    expect(isAwaitingNextStep(CampaignCustomerStatus.AwaitingResponse)).toBeTrue();
    expect(isAwaitingNextStep(CampaignCustomerStatus.WaitingForContent)).toBeTrue();
    for (const status of [CampaignCustomerStatus.Responded, CampaignCustomerStatus.OptedOut, CampaignCustomerStatus.HandedOff, CampaignCustomerStatus.Completed, CampaignCustomerStatus.Failed]) {
      expect(isAwaitingNextStep(status)).toBeFalse();
    }
  });
});

describe('canRetireCampaign', () => {
  it('is true for a Draft, Stopped or Completed campaign that is not yet retired', () => {
    expect(canRetireCampaign({ status: CampaignStatus.Draft, retiredAt: null })).toBeTrue();
    expect(canRetireCampaign({ status: CampaignStatus.Stopped })).toBeTrue();
    expect(canRetireCampaign({ status: CampaignStatus.Completed, retiredAt: null })).toBeTrue();
  });

  it('is false while the campaign is live, and once it is retired', () => {
    expect(canRetireCampaign({ status: CampaignStatus.Running, retiredAt: null })).toBeFalse();
    expect(canRetireCampaign({ status: CampaignStatus.Stopped, retiredAt: '2026-10-15T06:00:00Z' })).toBeFalse();
  });
});

describe('WaitingForContent', () => {
  it('is a listed status with a description and its own chip, so the audience legend and counts include it', () => {
    expect(CAMPAIGN_CUSTOMER_STATUS_ORDER).toContain(CampaignCustomerStatus.WaitingForContent);
    expect(CAMPAIGN_CUSTOMER_STATUS_DESCRIPTIONS[CampaignCustomerStatus.WaitingForContent]).toContain('first message');
    expect(campaignCustomerStatusChipClass(CampaignCustomerStatus.WaitingForContent)).toContain('paused');
  });

  it('is not a final state: nothing ends there', () => {
    expect(isAwaitingNextStep(CampaignCustomerStatus.WaitingForContent)).toBeTrue();
  });
});
