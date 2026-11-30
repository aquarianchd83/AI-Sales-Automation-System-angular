import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { BrowserModule } from '@angular/platform-browser';
import { MAT_DIALOG_DEFAULT_OPTIONS, MatDialogConfig } from '@angular/material/dialog';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { NgModule } from '@angular/core';

import { AppComponent } from './app.component';
import { ToastHostComponent } from './core/components/toast-host/toast-host.component';
import { AppRoutingModule } from './app-routing.module';
import { CoreModule } from './core/core.module';
import { LayoutModule } from './layout/layout.module';
import { AnalyticsService } from './core/services/analytics.service';
import { DialogInteractionService } from './shared/services/dialog-interaction.service';

@NgModule({
  declarations: [AppComponent, ToastHostComponent],
  imports: [
    BrowserModule,
    BrowserAnimationsModule,
    CoreModule,
    LayoutModule,
    AppRoutingModule,
  ],
  providers: [
    {
      provide: MAT_FORM_FIELD_DEFAULT_OPTIONS,
      useValue: { appearance: 'outline' },
    },
    {
      // Material caps a dialog at 80vw, which leaves a phone about 300px for a form. Keep a 16px
      // gutter each side instead; every dialog's own width still applies on wider screens.
      provide: MAT_DIALOG_DEFAULT_OPTIONS,
      useValue: { ...new MatDialogConfig(), maxWidth: 'calc(100vw - 32px)' },
    },
  ],
  bootstrap: [AppComponent],
})
export class AppModule {
  constructor(dialogInteraction: DialogInteractionService, analytics: AnalyticsService) {
    dialogInteraction.init();
    analytics.init();
  }
}
