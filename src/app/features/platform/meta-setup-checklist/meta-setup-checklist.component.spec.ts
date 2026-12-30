import { TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';

import { MetaSetupChecklist, MetaSetupStep } from '../../../core/models/platform-whatsapp.model';
import { NotificationService } from '../../../core/services/notification.service';
import { PlatformWhatsAppSettingsService } from '../../../core/services/platform-whatsapp-settings.service';
import { SharedModule } from '../../../shared/shared.module';
import { MetaSetupChecklistComponent } from './meta-setup-checklist.component';

const step = (over: Partial<MetaSetupStep>): MetaSetupStep => ({
  id: 'x',
  group: 'auto',
  title: 'A step',
  detail: 'Detail.',
  status: 'todo',
  metaUrl: null,
  canMarkDone: false,
  at: null,
  ...over,
});

const checklist = (over: Partial<MetaSetupChecklist> = {}): MetaSetupChecklist => ({
  mode: 'live',
  checkedAt: '2026-12-30T13:40:00Z',
  doneCount: 1,
  totalCount: 3,
  allDone: false,
  steps: [
    step({ id: 'config-id', title: 'Embedded Signup configuration ID', metaUrl: 'https://developers.facebook.com/apps/' }),
    step({ id: 'webhook', title: 'Webhook address', status: 'done', detail: 'Meta has called this address successfully. Last message received:', at: '2026-12-30T13:12:00Z' }),
    step({ id: 'app-review', group: 'manual', title: 'App Review approved', canMarkDone: true, metaUrl: 'https://developers.facebook.com/apps/' }),
  ],
  ...over,
});

describe('MetaSetupChecklistComponent', () => {
  let service: jasmine.SpyObj<PlatformWhatsAppSettingsService>;
  let notify: jasmine.SpyObj<NotificationService>;

  const create = (result: MetaSetupChecklist = checklist(), activeMode: 'test' | 'live' = 'live') => {
    service = jasmine.createSpyObj('PlatformWhatsAppSettingsService', ['getMetaChecklist', 'setMetaChecklistStep']);
    service.getMetaChecklist.and.returnValue(of(result));
    notify = jasmine.createSpyObj('NotificationService', ['success', 'error']);
    TestBed.configureTestingModule({
      declarations: [MetaSetupChecklistComponent],
      imports: [SharedModule, NoopAnimationsModule],
      providers: [
        { provide: PlatformWhatsAppSettingsService, useValue: service },
        { provide: NotificationService, useValue: notify },
      ],
    });
    const fixture = TestBed.createComponent(MetaSetupChecklistComponent);
    fixture.componentInstance.activeMode = activeMode;
    fixture.detectChanges();
    return fixture;
  };

  it('starts on the mode in use and shows the count and both groups', () => {
    const fixture = create();
    const el: HTMLElement = fixture.nativeElement;

    expect(service.getMetaChecklist).toHaveBeenCalledWith('live');
    expect(el.textContent).toContain('1 of 3 steps done');
    expect(el.querySelector('[data-step="config-id"]')?.textContent).toContain('Open Meta');
    expect(el.querySelector('[data-step="webhook"]')?.textContent).toContain('Done');
    expect(el.querySelector('[data-step="app-review"]')?.textContent).toContain('Mark as done');
  });

  it('switches to the other app and reads its checklist', () => {
    const fixture = create();
    service.getMetaChecklist.calls.reset();

    (fixture.nativeElement.querySelector('[data-mode="test"]') as HTMLButtonElement).click();

    expect(service.getMetaChecklist).toHaveBeenCalledWith('test');
  });

  it('ticks a step done inside Meta and shows the new checklist', () => {
    const fixture = create();
    service.setMetaChecklistStep.and.returnValue(
      of(checklist({ doneCount: 2, steps: [step({ id: 'app-review', group: 'manual', title: 'App Review approved', status: 'done', canMarkDone: true })] }))
    );

    (fixture.nativeElement.querySelector('[data-tick="app-review"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(service.setMetaChecklistStep).toHaveBeenCalledWith('live', 'app-review', true);
    expect(fixture.nativeElement.textContent).toContain('Marked done');
  });

  it('says so in plain words when a tick could not be saved', () => {
    const fixture = create();
    service.setMetaChecklistStep.and.returnValue(throwError(() => new Error('x')));

    (fixture.nativeElement.querySelector('[data-tick="app-review"]') as HTMLButtonElement).click();

    expect(notify.error).toHaveBeenCalledWith('That step could not be saved. Please try again.');
  });

  it('turns green with a plain message when every step is done', () => {
    const fixture = create(checklist({ doneCount: 3, allDone: true }));

    expect(fixture.nativeElement.textContent).toContain('Tenants can connect with Meta');
    expect(fixture.nativeElement.querySelector('.check--done')).not.toBeNull();
  });

  it('shows a plain message when the checklist cannot be loaded', () => {
    service = jasmine.createSpyObj('PlatformWhatsAppSettingsService', ['getMetaChecklist', 'setMetaChecklistStep']);
    service.getMetaChecklist.and.returnValue(throwError(() => new Error('x')));
    TestBed.configureTestingModule({
      declarations: [MetaSetupChecklistComponent],
      imports: [SharedModule, NoopAnimationsModule],
      providers: [
        { provide: PlatformWhatsAppSettingsService, useValue: service },
        { provide: NotificationService, useValue: jasmine.createSpyObj('NotificationService', ['error']) },
      ],
    });
    const fixture = TestBed.createComponent(MetaSetupChecklistComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('The checklist could not be loaded');
  });
});
