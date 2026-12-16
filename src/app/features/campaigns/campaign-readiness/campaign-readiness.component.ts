import { Component, EventEmitter, Input, Output } from '@angular/core';

import {
  Campaign,
  CampaignReadiness,
  CampaignReadinessAction,
  CampaignReadinessIssue,
  CampaignStatus,
} from '../../../core/models/campaign.model';

/**
 * The "Ready" cell of the campaigns grid, and the same answer as a panel on the campaign page: a green tick when everything is in
 * place, otherwise each reason in plain words with a button for the fix. Hovering the cell (or opening the panel) lists every
 * condition that was checked.
 */
@Component({
  selector: 'app-campaign-readiness',
  templateUrl: './campaign-readiness.component.html',
  styleUrls: ['./campaign-readiness.component.scss'],
})
export class CampaignReadinessComponent {
  @Input() campaign!: Campaign;
  /** `cell` is the compact grid version; `panel` shows every reason in full. */
  @Input() mode: 'cell' | 'panel' = 'cell';
  /** Emits the action code (TurnJobOn, StartNow, ...) of the button that was pressed. */
  @Output() action = new EventEmitter<string>();

  get readiness(): CampaignReadiness | null {
    return this.campaign.readiness ?? null;
  }

  /** Only campaigns that can still start or send have a readiness answer; finished and stopped ones show a dash. */
  get applies(): boolean {
    return !!this.readiness && !this.campaign.retiredAt;
  }

  get notRunning(): boolean {
    return this.campaign.status !== CampaignStatus.Running;
  }

  get readyText(): string {
    if (this.campaign.status === CampaignStatus.Running) {
      return 'Sending';
    }
    return this.campaign.status === CampaignStatus.Scheduled ? 'Ready. Starts by itself' : 'Ready to start';
  }

  get checksTooltip(): string {
    return (this.readiness?.checks ?? [])
      .map((c) => `${c.passed ? '✓' : '✗'} ${c.label}${c.detail ? ` (${c.detail})` : ''}`)
      .join('\n');
  }

  /** The server's suggested fix first, then the other ways out of the same problem (change the time, or start it by hand). */
  actionsFor(issue: CampaignReadinessIssue): CampaignReadinessAction[] {
    const actions = issue.action ? [issue.action] : [];
    const scheduled = this.campaign.status === CampaignStatus.Scheduled;
    if (issue.code === 'JobOff' && scheduled) {
      actions.push({ code: 'ChangeSchedule', label: 'Change schedule' }, { code: 'KeepManual', label: 'Start by hand' });
    } else if (issue.code === 'JobRunsTooLate' && scheduled) {
      actions.push({ code: 'ChangeSchedule', label: 'Change schedule' });
    } else if (issue.code === 'StartMissed' || issue.code === 'StartTimePassed') {
      actions.push({ code: 'ChangeSchedule', label: 'Change schedule' });
    }
    return actions;
  }

  press(code: string, event: Event): void {
    event.stopPropagation();
    this.action.emit(code);
  }
}
