import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';

import { SecretHealthComponent } from './components/secret-health/secret-health.component';
import { ConfirmDialogComponent } from './components/confirm-dialog/confirm-dialog.component';
import { CreditCostComponent } from './components/credit-cost/credit-cost.component';
import { StateSelectComponent } from './components/state-select/state-select.component';
import { PageHeaderComponent } from './components/page-header/page-header.component';
import { JobStatusBannerComponent } from './components/job-status-banner/job-status-banner.component';
import { AiTaskModelsComponent } from './components/ai-task-models/ai-task-models.component';
import { ModuleFlowsButtonComponent } from './components/module-flows/module-flows-button.component';
import { ModuleFlowsDialogComponent } from './components/module-flows/module-flows-dialog.component';
import { SecretEyeComponent } from './components/secret-eye/secret-eye.component';
import { HasRoleDirective } from './directives/has-role.directive';
import { InViewportDirective } from './directives/in-viewport.directive';
import { MaterialModule } from './material.module';
import { ZonedDatePipe } from './pipes/zoned-date.pipe';
import { GridSortPipe } from './pipes/grid-sort.pipe';
import { TenantDatePipe } from './pipes/tenant-date.pipe';
import { CustomerHistoryDialogComponent } from './components/customer-history-dialog/customer-history-dialog.component';
import { TenantJobsDialogComponent } from './components/tenant-jobs-dialog/tenant-jobs-dialog.component';
import { TenantJobListComponent } from './components/tenant-job-list/tenant-job-list.component';
import { TenantJobScheduleDialogComponent } from './components/tenant-job-schedule-dialog/tenant-job-schedule-dialog.component';
import { WhatsAppQrChannelComponent } from './components/whatsapp-qr-channel/whatsapp-qr-channel.component';
import { MetaConnectCardComponent } from './components/meta-connect-card/meta-connect-card.component';
import { QuestionnaireFormComponent } from './components/questionnaire-form/questionnaire-form.component';
import { PlatformWalletTopUpDialogComponent } from './components/platform-wallet-top-up-dialog/platform-wallet-top-up-dialog.component';
import { CreditHistoryComponent } from './components/credit-history/credit-history.component';
import { WhatsAppConnectionFormComponent } from './components/whatsapp-connection-form/whatsapp-connection-form.component';
import { WhatsAppDisplayNameComponent } from './components/whatsapp-display-name/whatsapp-display-name.component';

const DECLARATIONS = [
  WhatsAppDisplayNameComponent,
  SecretHealthComponent,
  SecretEyeComponent,
  ConfirmDialogComponent,
  CreditCostComponent,
  PageHeaderComponent,
  JobStatusBannerComponent,
  AiTaskModelsComponent,
  StateSelectComponent,
  HasRoleDirective,
  InViewportDirective,
  ModuleFlowsButtonComponent,
  ModuleFlowsDialogComponent,
  ZonedDatePipe,
  GridSortPipe,
  TenantDatePipe,
  TenantJobListComponent,
  TenantJobsDialogComponent,
  CustomerHistoryDialogComponent,
  TenantJobScheduleDialogComponent,
  WhatsAppConnectionFormComponent,
  MetaConnectCardComponent,
  WhatsAppQrChannelComponent,
  QuestionnaireFormComponent,
  PlatformWalletTopUpDialogComponent,
  CreditHistoryComponent,
];

/** Re-exported building blocks for feature modules. Holds no providers. */
@NgModule({
  declarations: DECLARATIONS,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterModule,
    MaterialModule,
  ],
  exports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterModule,
    MaterialModule,
    ...DECLARATIONS,
  ],
})
export class SharedModule {}
