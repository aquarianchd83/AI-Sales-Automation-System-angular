import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of } from 'rxjs';

import { CampaignCloneDialogComponent } from './campaign-clone-dialog.component';
import { Campaign } from '../../../core/models/campaign.model';
import { CampaignService } from '../../../core/services/campaign.service';
import { NotificationService } from '../../../core/services/notification.service';

describe('CampaignCloneDialogComponent', () => {
  const campaign = { id: 'c1', name: 'Diwali Offer', status: 'Completed' } as Campaign;
  let fixture: ComponentFixture<CampaignCloneDialogComponent>;
  let clone: jasmine.Spy;
  let close: jasmine.Spy;

  beforeEach(() => {
    clone = jasmine.createSpy('clone').and.returnValue(of({ ...campaign, id: 'c2' }));
    close = jasmine.createSpy('close');
    TestBed.configureTestingModule({
      declarations: [CampaignCloneDialogComponent],
      imports: [ReactiveFormsModule],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { campaign } },
        { provide: MatDialogRef, useValue: { close } },
        { provide: CampaignService, useValue: { clone } },
        { provide: NotificationService, useValue: { success: jasmine.createSpy('success') } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(CampaignCloneDialogComponent);
    fixture.detectChanges();
  });

  it('suggests "(copy)" as the name', () => {
    expect(fixture.componentInstance.form.controls.name.value).toBe('Diwali Offer (copy)');
  });

  it('does not clone without a name', () => {
    fixture.componentInstance.form.controls.name.setValue('   ');
    fixture.componentInstance.clone();
    expect(clone).not.toHaveBeenCalled();
  });

  it('sends the trimmed name and closes with the new campaign', () => {
    fixture.componentInstance.form.controls.name.setValue('  Holi push ');
    fixture.componentInstance.clone();
    expect(clone).toHaveBeenCalledWith('c1', 'Holi push');
    expect(close).toHaveBeenCalledWith(jasmine.objectContaining({ id: 'c2' }));
  });
});
