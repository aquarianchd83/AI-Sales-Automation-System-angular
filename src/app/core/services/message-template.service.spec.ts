import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { MessageTemplateService } from './message-template.service';
import { environment } from '../../../environments/environment';

describe('MessageTemplateService', () => {
  let service: MessageTemplateService;
  let http: HttpTestingController;
  const baseUrl = `${environment.apiBaseUrl}/message-templates`;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    service = TestBed.inject(MessageTemplateService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends only bodyText and isActive on update', () => {
    service.update('t1', { bodyText: 'Hi {{FirstName}}', isActive: true }).subscribe();

    const req = http.expectOne(`${baseUrl}/t1`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ bodyText: 'Hi {{FirstName}}', isActive: true });
    req.flush({});
  });

  it('sends language and category on update when given', () => {
    service
      .update('t1', { bodyText: 'Hi', isActive: true, language: 'hi', category: 'Utility' })
      .subscribe();

    const req = http.expectOne(`${baseUrl}/t1`);
    expect(req.request.body).toEqual({ bodyText: 'Hi', isActive: true, language: 'hi', category: 'Utility' });
    req.flush({});
  });

  it('posts the new status to review', () => {
    service.review('t1', { status: 'Approved' }).subscribe();

    const req = http.expectOne(`${baseUrl}/t1/review`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ status: 'Approved' });
    req.flush({});
  });

  it('asks for one account\'s templates when an account is given', () => {
    service.getPaged({ page: 1, pageSize: 100 }, 'current').subscribe();

    const req = http.expectOne((r) => r.url === baseUrl);
    expect(req.request.params.get('account')).toBe('current');
    req.flush({ items: [], totalCount: 0, page: 1, pageSize: 100 });
  });

  it('asks for every template when no account is given', () => {
    service.getPaged({ page: 1, pageSize: 100 }).subscribe();

    const req = http.expectOne((r) => r.url === baseUrl);
    expect(req.request.params.has('account')).toBeFalse();
    req.flush({ items: [], totalCount: 0, page: 1, pageSize: 100 });
  });

  it('loads the accounts the templates live on', () => {
    service.getAccounts().subscribe();

    const req = http.expectOne(`${baseUrl}/accounts`);
    expect(req.request.method).toBe('GET');
    req.flush({ currentAccountId: '1', accounts: [], unlinkedCount: 0 });
  });
});
