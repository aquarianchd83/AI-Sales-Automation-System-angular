import { fakeAsync, tick } from '@angular/core/testing';

import { NotificationService, TOAST_AUTO_HIDE_MS } from './notification.service';

describe('NotificationService', () => {
  let service: NotificationService;
  let toasts: { message: string }[];
  let banners: { message: string; kind: string }[];

  beforeEach(() => {
    service = new NotificationService();
    service.toasts$.subscribe((t) => (toasts = t));
    service.banners$.subscribe((b) => (banners = b));
  });

  it('hides a success toast after 5 seconds', fakeAsync(() => {
    service.success('Saved');
    expect(toasts.length).toBe(1);

    tick(TOAST_AUTO_HIDE_MS - 1);
    expect(toasts.length).toBe(1);

    tick(1);
    expect(toasts.length).toBe(0);
  }));

  it('shows an error as a banner, with its Error ID, when a banner area is on the page', () => {
    const unregister = service.registerBannerHost();
    service.error('Something broke', 'ERR-ABC123');

    expect(toasts.length).toBe(0);
    expect(banners.length).toBe(1);
    expect(banners[0].kind).toBe('error');
    expect((banners[0] as { errorId?: string }).errorId).toBe('ERR-ABC123');
    unregister();
  });

  it('keeps an error toast that carries an Error ID until it is dismissed when there is no banner area', fakeAsync(() => {
    service.error('Something broke', 'ERR-ABC123');
    tick(TOAST_AUTO_HIDE_MS * 4);
    expect(toasts.length).toBe(1);
  }));

  it('shows an error as a toast while a pop-up window is open', fakeAsync(() => {
    const unregister = service.registerBannerHost();
    const dialog = document.createElement('div');
    dialog.className = 'cdk-overlay-container';
    dialog.innerHTML = '<div class="mat-mdc-dialog-container"></div>';
    document.body.appendChild(dialog);

    service.error('Could not save');
    expect(banners.length).toBe(0);
    expect(toasts.length).toBe(1);

    tick(TOAST_AUTO_HIDE_MS);
    dialog.remove();
    unregister();
  }));

  it('shows info as a banner, once, when a banner area is on the page', () => {
    const unregister = service.registerBannerHost();
    service.info('No changes to save.');
    service.info('No changes to save.');

    expect(banners.length).toBe(1);
    expect(toasts.length).toBe(0);

    service.clearBanners();
    expect(banners.length).toBe(0);
    unregister();
  });

  it('falls back to a toast when no banner area is on screen', fakeAsync(() => {
    service.bannerError('Could not load it.');

    expect(banners.length).toBe(0);
    expect(toasts.length).toBe(1);
    tick(TOAST_AUTO_HIDE_MS);
  }));


  it('stacks toasts in order and removes only the dismissed one', () => {
    const service = new NotificationService();
    let shown: string[] = [];
    service.toasts$.subscribe((list) => (shown = list.map((t) => t.message)));

    service.success('one');
    service.error('two');
    service.success('three');
    expect(shown).toEqual(['one', 'two', 'three']);

    let ids: number[] = [];
    service.toasts$.subscribe((list) => (ids = list.map((t) => t.id))).unsubscribe();
    service.dismiss(ids[1]);
    expect(shown).toEqual(['one', 'three']);
  });
});
