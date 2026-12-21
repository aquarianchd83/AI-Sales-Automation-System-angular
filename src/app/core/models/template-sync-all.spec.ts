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

  it('says how many templates were imported from WhatsApp', () => {
    const out = describeTemplateSyncAll(result({ importedCount: 8 }));
    expect(out.message).toBe('All templates are synced with WhatsApp. 8 templates imported from your WhatsApp account.');
  });

  it('lists each template WhatsApp did not accept and what to do', () => {
    const out = describeTemplateSyncAll(
      result({ pushFailures: [{ templateId: 'x', whatsAppTemplateName: 'promo_1', errorMessage: 'Invalid name' }] })
    );
    expect(out.kind).toBe('error');
    expect(out.message).toContain('• promo_1: Invalid name');
    expect(out.message).toContain('click Sync on their row');
  });

  it('says nothing was synced when the account is not connected', () => {
    const out = describeTemplateSyncAll(result({ connected: false, notConnectedReason: 'This account is not connected to a WhatsApp Business Account on Meta yet.' }));
    expect(out.kind).toBe('error');
    expect(out.message).toContain('because WhatsApp is disconnected');
    expect(out.message).toContain('not connected');
  });

  it('shows why WhatsApp would not give its list instead of "synced"', () => {
    const out = describeTemplateSyncAll(result({ readError: 'Could not read the templates on your WhatsApp account: Error validating access token' }));
    expect(out.kind).toBe('error');
    expect(out.message).toContain('Nothing was changed.');
    expect(out.message).toContain('access token');
  });

  it('tells how many templates were missing on the connected account and sent again', () => {
    const out = describeTemplateSyncAll(result({ missingOnMetaCount: 9, createdCount: 9 }));
    expect(out.message).toContain('9 templates were not found in your connected WhatsApp account');
    expect(out.message).toContain('"Not on Meta"');
    expect(out.message).toContain('9 templates sent to WhatsApp for review.');
  });
});
