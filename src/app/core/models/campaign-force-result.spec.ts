import { describeForceResult } from './campaign.model';

describe('describeForceResult', () => {
  it('says plainly when there was nobody to send to', () => {
    const out = describeForceResult({ considered: 0, sent: 0, failed: 0, skipped: 0 });
    expect(out.kind).toBe('info');
    expect(out.message).toContain('Nobody is waiting');
  });

  it('celebrates when everything went out', () => {
    const out = describeForceResult({ considered: 2, sent: 2, failed: 0, skipped: 0 });
    expect(out).toEqual({ kind: 'success', message: 'Done! 2 messages sent.' });
  });

  it('gives the reason when nothing was sent', () => {
    const out = describeForceResult({ considered: 1, sent: 0, failed: 0, skipped: 1, reasons: ['You have no message credits left.'] });
    expect(out.kind).toBe('error');
    expect(out.message).toBe('The message was not sent.\nWhy:\n• You have no message credits left.');
  });

  it('groups the same reason once with how many customers it affects', () => {
    const out = describeForceResult({ considered: 4, sent: 1, failed: 0, skipped: 3, reasons: ['A', 'A', 'B'] });
    expect(out.kind).toBe('info');
    expect(out.message).toBe('1 message sent. 3 messages could not be sent yet.\nWhy:\n• A (2 customers)\n• B');
  });

  it('falls back to a checklist when the server sends no reasons', () => {
    const out = describeForceResult({ considered: 1, sent: 0, failed: 1, skipped: 0 });
    expect(out.message).toContain('approved WhatsApp template');
  });
});
