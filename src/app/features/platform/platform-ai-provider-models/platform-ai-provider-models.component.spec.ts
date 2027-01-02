import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { of } from 'rxjs';
import { MatDialog } from '@angular/material/dialog';

import { AiModelRefreshResult } from '../../../core/models/platform.model';

import { AiProviderModelService } from '../../../core/services/ai-provider-model.service';
import { NotificationService } from '../../../core/services/notification.service';
import { SharedModule } from '../../../shared/shared.module';
import { PlatformAiProviderModelsComponent } from './platform-ai-provider-models.component';

describe('PlatformAiProviderModelsComponent', () => {
  const status = { autoEnabled: true, everyDays: 7, lastRefreshedAtUtc: null, lastSource: null };
  const service = {
    getAll: () => of([]),
    getRefreshStatus: () => of(status),
    refresh: () => of(result),
    saveRefreshSettings: (autoEnabled: boolean, everyDays: number) => of({ ...status, autoEnabled, everyDays }),
  };
  const result: AiModelRefreshResult = {
    ranAtUtc: '2027-01-01T10:00:00Z',
    removed: [{ provider: 'Google', displayName: 'Old', modelId: 'gemini-1.5-pro' }],
    kept: [{ provider: 'Google', displayName: 'Mid', modelId: 'gemini-2.0-flash', usedIn: ['Model by task (Customer replies)'] }],
    replaced: [{ provider: 'OpenAI', displayName: 'Mini', modelId: 'gpt-5-mini', replacedWithModelId: 'gpt-5.4-mini', usedIn: ['Model by task (Lead discovery)', 'Model by task (Copilot)'] }],
    providers: [{ provider: 'OpenAI', checked: false, message: 'No API key is saved for OpenAI, so its models were left as they are.' }],
  };

  function render() {
    TestBed.configureTestingModule({
      declarations: [PlatformAiProviderModelsComponent],
      imports: [SharedModule, NoopAnimationsModule, RouterTestingModule],
      providers: [
        { provide: AiProviderModelService, useValue: service },
        { provide: NotificationService, useValue: { success: () => undefined, error: () => undefined } },
      ],
    });
    const fixture = TestBed.createComponent(PlatformAiProviderModelsComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, root: fixture.nativeElement as HTMLElement };
  }

  it('has a Back button that returns to the previous page', () => {
    const { component, root } = render();
    spyOn(component, 'hasHistory').and.returnValue(true);
    const back = spyOn(TestBed.inject(Location), 'back');

    (root.querySelector('[data-testid="back-button"]') as HTMLButtonElement).click();

    expect(back).toHaveBeenCalled();
  });

  it('opened directly, Back goes to AI Providers instead', () => {
    const { component } = render();
    spyOn(component, 'hasHistory').and.returnValue(false);
    const navigate = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);

    component.goBack();

    expect(navigate).toHaveBeenCalledWith('/settings/ai-providers');
  });

  it('Refresh models asks to confirm, then shows what was removed, kept and not checked', () => {
    const { component, root, fixture } = render();
    spyOn(TestBed.inject(MatDialog), 'open').and.returnValue({ afterClosed: () => of(true) } as never);

    (root.querySelector('[data-testid="refresh-models"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(component.refreshHeadline).toBe('Refresh done: 1 model removed, 2 settings moved to a newer model, 1 kept because no replacement was available.');
    const text = (root.querySelector('[data-testid="refresh-result"]') as HTMLElement).textContent ?? '';
    expect(text).toContain('Google: removed gemini-1.5-pro.');
    expect(text).toContain('gemini-2.0-flash is no longer offered by Google but is still chosen in Model by task (Customer replies), and no other Google model of the same kind is available, so it was left as it is.');
    expect(text).toContain('gpt-5-mini is no longer offered by OpenAI. Model by task (Lead discovery) and Model by task (Copilot) now use gpt-5.4-mini.');
    expect(text).toContain('Could not check OpenAI');
  });

  it('does nothing when the confirmation is cancelled', () => {
    const { root, fixture, component } = render();
    spyOn(TestBed.inject(MatDialog), 'open').and.returnValue({ afterClosed: () => of(false) } as never);

    (root.querySelector('[data-testid="refresh-models"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(component.refreshResult).toBeNull();
  });

  it('saves the automatic refresh switch and days', () => {
    const { component } = render();
    const save = spyOn(service, 'saveRefreshSettings').and.callThrough();
    component.autoEnabled = false;
    component.everyDays = 14;

    component.saveAuto();

    expect(save).toHaveBeenCalledWith(false, 14);
  });
});
