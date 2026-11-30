import { NotificationService } from './notification.service';

describe('NotificationService', () => {
  it('stacks toasts in order and removes only the dismissed one', () => {
    const service = new NotificationService();
    let shown: string[] = [];
    service.toasts$.subscribe((list) => (shown = list.map((t) => t.message)));

    service.success('one');
    service.error('two');
    service.info('three');
    expect(shown).toEqual(['one', 'two', 'three']);

    let ids: number[] = [];
    service.toasts$.subscribe((list) => (ids = list.map((t) => t.id))).unsubscribe();
    service.dismiss(ids[1]);
    expect(shown).toEqual(['one', 'three']);
  });
});
