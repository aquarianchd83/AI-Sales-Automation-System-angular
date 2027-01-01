import { Component, Input, OnChanges, OnInit, SimpleChanges } from '@angular/core';
import { finalize } from 'rxjs/operators';

import { MetaSetupChecklist, MetaSetupStep, WhatsAppMode } from '../../../core/models/platform-whatsapp.model';
import { NotificationService } from '../../../core/services/notification.service';
import { PlatformWhatsAppSettingsService } from '../../../core/services/platform-whatsapp-settings.service';

/**
 * "Meta setup checklist" on the Platform WhatsApp page: what is still needed before tenants can use "Connect with Meta", for the Test or the Live Meta app.
 * The first group is read from what is saved here (and from Meta); the second is done inside Meta, so the admin ticks it. Read-only for everything else:
 * it never switches "Connect with Meta" on or off.
 */
@Component({
  selector: 'app-meta-setup-checklist',
  templateUrl: './meta-setup-checklist.component.html',
  styleUrls: ['./meta-setup-checklist.component.scss'],
})
export class MetaSetupChecklistComponent implements OnInit, OnChanges {
  /** The mode the page is using now; the tabs start there. */
  @Input() activeMode: WhatsAppMode = 'test';
  /** Changes whenever the page saved something, so the checklist reads the new values. */
  @Input() refreshKey: unknown;

  readonly modes: WhatsAppMode[] = ['live', 'test'];
  mode: WhatsAppMode = 'test';
  checklist: MetaSetupChecklist | null = null;
  loading = false;
  failed = false;
  saving: string | null = null;
  private started = false;

  constructor(private readonly settings: PlatformWhatsAppSettingsService, private readonly notify: NotificationService) {}

  ngOnInit(): void {
    this.mode = this.activeMode;
    this.started = true;
    this.load();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (this.started && changes['refreshKey'] && !changes['refreshKey'].firstChange) {
      this.load();
    }
  }

  label(mode: WhatsAppMode): string {
    return mode === 'live' ? 'Live app' : 'Test app';
  }

  get autoSteps(): MetaSetupStep[] {
    return (this.checklist?.steps ?? []).filter((s) => s.group === 'auto');
  }

  get manualSteps(): MetaSetupStep[] {
    return (this.checklist?.steps ?? []).filter((s) => s.group === 'manual');
  }

  /** null = not chosen yet: open while steps are missing, closed once everything is done. */
  private openChoice: boolean | null = null;

  get isOpen(): boolean {
    return this.openChoice ?? !this.checklist?.allDone;
  }

  toggleOpen(): void {
    this.openChoice = !this.isOpen;
  }

  get percent(): number {
    const c = this.checklist;
    return c && c.totalCount ? Math.round((c.doneCount / c.totalCount) * 100) : 0;
  }

  selectMode(mode: WhatsAppMode): void {
    if (mode !== this.mode) {
      this.mode = mode;
      this.load();
    }
  }

  load(): void {
    this.loading = true;
    this.failed = false;
    const mode = this.mode;
    this.settings
      .getMetaChecklist(mode)
      .pipe(finalize(() => (this.loading = false)))
      .subscribe({
        next: (checklist) => {
          if (mode === this.mode) {
            this.checklist = checklist;
          }
        },
        error: () => (this.failed = true),
      });
  }

  toggle(step: MetaSetupStep): void {
    if (this.saving) {
      return;
    }
    const mode = this.mode;
    this.saving = step.id;
    this.settings
      .setMetaChecklistStep(mode, step.id, step.status !== 'done')
      .pipe(finalize(() => (this.saving = null)))
      .subscribe({
        next: (checklist) => {
          if (mode === this.mode) {
            this.checklist = checklist;
          }
        },
        error: () => this.notify.error('That step could not be saved. Please try again.'),
      });
  }

  trackById(_: number, step: MetaSetupStep): string {
    return step.id;
  }
}
