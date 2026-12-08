import { LayoutModule as CdkLayoutModule } from '@angular/cdk/layout';
import { NgModule } from '@angular/core';

import { BannerHostComponent } from '../core/components/banner-host/banner-host.component';
import { SharedModule } from '../shared/shared.module';
import { CopilotPanelComponent } from './copilot/copilot-panel.component';
import { KnowledgeHubComponent } from './knowledge-hub/knowledge-hub.component';
import { ShellComponent } from './shell/shell.component';

@NgModule({
  declarations: [ShellComponent, KnowledgeHubComponent],
  imports: [SharedModule, CdkLayoutModule, BannerHostComponent, CopilotPanelComponent],
  exports: [ShellComponent, KnowledgeHubComponent],
})
export class LayoutModule {}
