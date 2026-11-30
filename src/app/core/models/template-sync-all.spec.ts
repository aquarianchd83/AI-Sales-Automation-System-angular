import { TemplateSyncResult, describeTemplateSyncAll } from './message-template.model';

function result(over: Partial<TemplateSyncResult> = {}): TemplateSyncResult {
  return {
    pushCandidateCount: 0, createdCount: 0, updatedCount: 0, pushFailures: [],
    remoteTemplateCount: 9, matchedCount: 9, statusUpdatedCount: 0, unmatchedRemoteTemplateNames: [], ...over,
  };
}

describe('describeTemplateSyncAll', () => {
  it('says everything is up to date when nothing changed', () => {
    expect(describeTemplateSyncAll(result())).toEqual({
      kind: 'success',
      message: 'All templates are synced with WhatsApp. Everything was already up to date.',
    });
  });

  it('says what changed', () => {
    const out = describeTemplateSyncAll(result({ createdCount: 1, statusUpdatedCount: 2 }));
    expect(out.message).toBe(
      'All templates are synced with WhatsApp. 1 template sent to WhatsApp for review. 2 templates got a new status from WhatsApp.'
    );
  });

  it('lists each template WhatsApp did not accept and what to do', () => {
    const out = describeTemplateSyncAll(
      result({ pushFailures: [{ templateId: 'x', whatsAppTemplateName: 'promo_1', errorMessage: 'Invalid name' }] })
    );
    expect(out.kind).toBe('error');
    expect(out.message).toContain('• promo_1: Invalid name');
    expect(out.message).toContain('click Sync on their row');
  });
});
