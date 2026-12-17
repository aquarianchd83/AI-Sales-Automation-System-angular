import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

import { CampaignAudienceDialogComponent } from './campaign-audience-dialog/campaign-audience-dialog.component';
import { CampaignCreatedDialogComponent } from './campaign-created-dialog/campaign-created-dialog.component';
import { CampaignReadinessComponent } from './campaign-readiness/campaign-readiness.component';
import { CampaignCustomerJourneyDialogComponent } from './campaign-customer-journey-dialog/campaign-customer-journey-dialog.component';
import { CampaignDetailComponent } from './campaign-detail/campaign-detail.component';
import { CampaignFormDialogComponent } from './campaign-form-dialog/campaign-form-dialog.component';
import { CampaignListComponent } from './campaign-list/campaign-list.component';
import { CampaignMessageHistoryListComponent } from './campaign-message-history-list/campaign-message-history-list.component';
import { CampaignPipelineComponent } from './campaign-pipeline/campaign-pipeline.component';
import { CampaignCloneDialogComponent } from './campaign-clone-dialog/campaign-clone-dialog.component';
import { CampaignRetireDialogComponent } from './campaign-retire-dialog/campaign-retire-dialog.component';
import { CampaignStepDeliveryComponent } from './campaign-step-delivery/campaign-step-delivery.component';
import { CampaignStepDialogComponent } from './campaign-step-dialog/campaign-step-dialog.component';
import { SharedModule } from '../../shared/shared.module';

const routes: Routes = [
  { path: '', component: CampaignListComponent },
  { path: ':id', component: CampaignDetailComponent },
  { path: ':id/history', component: CampaignMessageHistoryListComponent },
];

@NgModule({
  declarations: [
    CampaignListComponent,
    CampaignDetailComponent,
    CampaignCustomerJourneyDialogComponent,
    CampaignFormDialogComponent,
    CampaignRetireDialogComponent,
    CampaignCloneDialogComponent,
    CampaignStepDialogComponent,
    CampaignAudienceDialogComponent,
    CampaignMessageHistoryListComponent,
    CampaignStepDeliveryComponent,
    CampaignPipelineComponent,
    CampaignReadinessComponent,
    CampaignCreatedDialogComponent,
  ],
  imports: [SharedModule, RouterModule.forChild(routes)],
})
export class CampaignsModule {}
