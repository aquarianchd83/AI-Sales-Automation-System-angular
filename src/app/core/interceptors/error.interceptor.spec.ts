import { HttpClient, HTTP_INTERCEPTORS } from '@angular/common/http';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AnalyticsService } from '../services/analytics.service';
import { NotificationService } from '../services/notification.service';
import { ErrorInterceptor } from './error.interceptor';

describe('ErrorInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let notify: jasmine.SpyObj<NotificationService>;

  beforeEach(() => {
    notify = jasmine.createSpyObj('NotificationService', ['error', 'bannerError']);
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        { provide: HTTP_INTERCEPTORS, useClass: ErrorInterceptor, multi: true },
        { provide: NotificationService, useValue: notify },
        { provide: AnalyticsService, useValue: { trackApiError: () => undefined } },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  const fail = (status: number, body: object, method: 'GET' | 'POST' = 'POST') => {
    (method === 'GET' ? http.get('/x') : http.post('/x', {})).subscribe({ error: () => undefined });
    backend.expectOne('/x').flush(body, { status, statusText: 'err' });
  };

  it('shows a toast for an ordinary failure', () => {
    fail(500, { title: 'Something broke' });

    expect(notify.error).toHaveBeenCalledWith('Something broke', undefined);
  });

  it('shows a banner when a page could not load (GET without an Error ID)', () => {
    fail(404, { title: 'Customer not found.' }, 'GET');

    expect(notify.bannerError).toHaveBeenCalledWith('Customer not found.');
    expect(notify.error).not.toHaveBeenCalled();
  });

  it('keeps the toast with the Error ID when a GET fails unexpectedly', () => {
    fail(500, { title: 'An unexpected error occurred.', errorId: 'ERR-8F3K2' }, 'GET');

    expect(notify.error).toHaveBeenCalledWith('An unexpected error occurred.', 'ERR-8F3K2');
  });

  it('passes the Error ID of an unexpected failure to the toast so the user can quote it', () => {
    fail(500, { title: 'An unexpected error occurred.', errorId: 'ERR-8F3K2' });

    expect(notify.error).toHaveBeenCalledWith('An unexpected error occurred.', 'ERR-8F3K2');
  });

  it('stays quiet when a feature is outside the plan - the locked menu entry and its preview page say so', () => {
    fail(403, { title: 'Content Studio is not part of your plan. Upgrade to Premium to use it.' });

    expect(notify.error).not.toHaveBeenCalled();
  });

  it('still shows other refusals', () => {
    fail(403, { title: 'You do not have permission to do that.' });

    expect(notify.error).toHaveBeenCalledTimes(1);
  });

  it('stays quiet on the customer-facing /public/ pages, which explain every outcome themselves', () => {
    http.get('/api/v1/public/consent/tok').subscribe({ error: () => undefined });
    backend.expectOne('/api/v1/public/consent/tok').flush({ state: 'Invalid' }, { status: 404, statusText: 'Not Found' });

    expect(notify.error).not.toHaveBeenCalled();
  });
});
