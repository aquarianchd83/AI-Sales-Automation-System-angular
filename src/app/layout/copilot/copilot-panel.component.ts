import { CommonModule } from '@angular/common';
import { AfterViewChecked, Component, ElementRef, EventEmitter, HostListener, OnDestroy, Output, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { Subscription } from 'rxjs';

import {
  COPILOT_FOLLOW_UPS,
  COPILOT_SUGGESTIONS,
  CopilotBlock,
  CopilotMessage,
  parseCopilotReply,
} from '../../core/models/copilot.model';
import { featurePreviewCommands } from '../../core/models/feature-preview.model';
import { PLATFORM_FEATURES, PLATFORM_FEATURE_LABELS } from '../../core/models/wallet.model';
import { CopilotService } from '../../core/services/copilot.service';

interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
  blocks: CopilotBlock[];
  /** Modules the answer is about that the plan does not include. */
  locked: { name: string; link: string[] }[];
  failed?: boolean;
}

/** The Copilot chat panel: opens from the "Ask Copilot" button in the top bar and slides in from the right. Read-only: it only asks questions. */
@Component({
  selector: 'app-copilot-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, RouterModule],
  templateUrl: './copilot-panel.component.html',
  styleUrls: ['./copilot-panel.component.scss'],
})
export class CopilotPanelComponent implements AfterViewChecked, OnDestroy {
  @Output() closed = new EventEmitter<void>();
  @ViewChild('scroller') private scroller?: ElementRef<HTMLElement>;
  @ViewChild('input') private input?: ElementRef<HTMLInputElement>;

  readonly suggestions = COPILOT_SUGGESTIONS;
  readonly followUps = COPILOT_FOLLOW_UPS;
  readonly maxLength = 1000;

  turns: ChatTurn[] = [];
  draft = '';
  sending = false;

  private sub?: Subscription;
  private scrollDown = false;

  constructor(private readonly copilot: CopilotService) {}

  ngAfterViewChecked(): void {
    if (this.scrollDown && this.scroller) {
      this.scroller.nativeElement.scrollTop = this.scroller.nativeElement.scrollHeight;
      this.scrollDown = false;
    }
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.close();
  }

  close(): void {
    this.closed.emit();
  }

  newChat(): void {
    this.sub?.unsubscribe();
    this.turns = [];
    this.draft = '';
    this.sending = false;
    setTimeout(() => this.input?.nativeElement.focus());
  }

  get canSend(): boolean {
    return !this.sending && this.draft.trim().length > 0;
  }

  ask(text: string): void {
    const question = text.trim();
    if (!question || this.sending) {
      return;
    }
    const history: CopilotMessage[] = this.turns.filter((t) => !t.failed).map((t) => ({ role: t.role, content: t.text }));
    this.turns.push({ role: 'user', text: question, blocks: [], locked: [] });
    this.draft = '';
    this.sending = true;
    this.scrollDown = true;
    this.sub = this.copilot.chat([...history, { role: 'user', content: question }]).subscribe({
      next: (r) => {
        this.turns.push({
          role: 'assistant',
          text: r.reply,
          blocks: parseCopilotReply(r.reply),
          locked: this.lockedFor(r.lockedModules, `${r.reply} ${question}`),
          failed: !r.available,
        });
        this.sending = false;
        this.scrollDown = true;
      },
      error: () => {
        this.turns.push({
          role: 'assistant',
          text: 'Sorry, I could not answer that just now. Please try again in a moment.',
          blocks: [],
          locked: [],
          failed: true,
        });
        this.sending = false;
        this.scrollDown = true;
      },
    });
  }

  /** The plan-locked modules the question or answer is about, each with the page that shows what it does. */
  private lockedFor(modules: string[], text: string): { name: string; link: string[] }[] {
    const lower = text.toLowerCase();
    return modules
      .filter((m) => lower.includes(m.toLowerCase()))
      .map((name) => {
        const feature = PLATFORM_FEATURES.find((f) => PLATFORM_FEATURE_LABELS[f].toLowerCase() === name.toLowerCase());
        return { name, link: feature ? featurePreviewCommands(feature) : ['/packages'] };
      });
  }

  send(): void {
    this.ask(this.draft);
  }

  get showFollowUps(): boolean {
    const last = this.turns[this.turns.length - 1];
    return !this.sending && !!last && last.role === 'assistant' && !last.failed;
  }

  onEnter(event: Event): void {
    event.preventDefault();
    this.send();
  }
}
