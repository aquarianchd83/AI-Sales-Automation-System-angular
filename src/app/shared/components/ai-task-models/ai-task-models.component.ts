import { Component, OnInit } from '@angular/core';

import { AiProviderId, AiTaskModelCell, AiTaskModelChoice, AiTaskModelGroup, AiTaskModels } from '../../../core/models/platform.model';
import { NotificationService } from '../../../core/services/notification.service';
import { PlatformAiProvidersService } from '../../../core/services/platform-ai-providers.service';

/** The value of the "Same as chat model" entry: a blank model puts the group back on the provider's chat model. */
export const SAME_AS_CHAT = '';

export type ModelPreset = 'lowest' | 'balanced' | 'best';

/** Which models each quick-setup preset prefers, in order, by provider. Only models in the provider's own option list can be chosen. */
type Prefs = Partial<Record<AiProviderId, RegExp[]>>;
const HAIKU = /haiku/i;
const SONNET = /sonnet/i;
const GPT_MINI = /mini/i;
const GPT_NANO = /nano/i;
const GPT_TOP = /^gpt-5(\.\d+)?$/i;
const FLASH_LITE = /flash-lite/i;
const FLASH = /flash(?!-lite)/i;
const PRO = /pro/i;

const SIMPLE_LOW: Prefs = { Anthropic: [HAIKU], OpenAI: [GPT_NANO, GPT_MINI], Google: [FLASH_LITE, FLASH] };
const SMART_LOW: Prefs = { Anthropic: [HAIKU], OpenAI: [GPT_MINI, GPT_NANO], Google: [FLASH_LITE, FLASH] };
const MIDDLE: Prefs = { Anthropic: [HAIKU], OpenAI: [GPT_MINI, GPT_NANO], Google: [FLASH, FLASH_LITE] };
const TOP: Prefs = { Anthropic: [SONNET, HAIKU], OpenAI: [GPT_TOP, GPT_MINI], Google: [PRO, FLASH] };

/** Simple text jobs never need more than a small model, so even "Best quality" keeps them on a mid-size one. */
const SIMPLE_GROUPS = ['CustomerReplies', 'KeywordsAndRewrites'];
const PRESETS: Record<ModelPreset, { simple: Prefs; smart: Prefs; copilot: Prefs; label: string; about: string }> = {
  lowest: {
    simple: SIMPLE_LOW,
    smart: SMART_LOW,
    copilot: MIDDLE,
    label: 'Lowest cost',
    about: 'The cheapest model that can do each job. Lead discovery uses only models that can search the web; scanned pages only models that read images.',
  },
  balanced: {
    simple: SIMPLE_LOW,
    smart: MIDDLE,
    copilot: MIDDLE,
    label: 'Balanced',
    about: 'Cheap models for replies and keywords, mid-size models for documents, lead discovery and Copilot.',
  },
  best: {
    simple: MIDDLE,
    smart: TOP,
    copilot: TOP,
    label: 'Best quality',
    about: 'The strongest model for documents, lead discovery and Copilot. Expect a much higher cost.',
  },
};

/**
 * "Model by task" on the AI Providers page. Each group of tasks (customer replies, product knowledge, keywords and rewrites) can run on its own
 * model, per provider: a fast cheap one for replies, an accurate one for documents, the cheapest for keywords. Nothing chosen means the provider's
 * chat model, so the card changes nothing until an operator uses it. Prices come from the AI Provider Charges page, and a model without one is
 * flagged, because a cost with no price is counted as free.
 */
@Component({
  selector: 'app-ai-task-models',
  templateUrl: './ai-task-models.component.html',
  styleUrls: ['./ai-task-models.component.scss'],
})
export class AiTaskModelsComponent implements OnInit {
  readonly sameAsChat = SAME_AS_CHAT;

  groups: AiTaskModelGroup[] = [];
  loading = true;
  failed = false;
  saving = false;

  readonly presets: { key: ModelPreset; label: string; icon: string }[] = [
    { key: 'lowest', label: PRESETS.lowest.label, icon: 'savings' },
    { key: 'balanced', label: PRESETS.balanced.label, icon: 'balance' },
    { key: 'best', label: PRESETS.best.label, icon: 'star' },
  ];
  /** The quick setup last used, so its description stays visible. Cleared when the draft is discarded or saved. */
  activePreset: ModelPreset | null = null;

  /** What the operator has picked but not saved yet, by "group/provider". */
  private readonly draft = new Map<string, string>();

  constructor(private readonly api: PlatformAiProvidersService, private readonly notify: NotificationService) {}

  ngOnInit(): void {
    this.load();
  }

  get dirty(): boolean {
    return this.draft.size > 0;
  }

  /** What a select shows: the pending pick, else what is saved ('' for "Same as chat model"). */
  valueOf(group: AiTaskModelGroup, cell: AiTaskModelCell): string {
    const picked = this.draft.get(this.keyOf(group, cell)) ?? cell.selected;
    // A group with no blank entry always shows a real model, even before one has been saved.
    return picked ?? (group.allowDefault ? SAME_AS_CHAT : cell.effectiveModel);
  }

  pick(group: AiTaskModelGroup, cell: AiTaskModelCell, model: string): void {
    const key = this.keyOf(group, cell);
    // Choosing what is already saved is no change.
    if (model === (cell.selected ?? (group.allowDefault ? SAME_AS_CHAT : cell.effectiveModel))) {
      this.draft.delete(key);
    } else {
      this.draft.set(key, model);
    }
  }

  /** The model the group would run on with the pick in place, and its price - the same figures the server shows once saved. */
  shown(group: AiTaskModelGroup, cell: AiTaskModelCell): { model: string; hasPrice: boolean; inputPer1M: number | null; outputPer1M: number | null } {
    const value = this.valueOf(group, cell);
    const model = value === SAME_AS_CHAT ? cell.chatModel : value;
    const option = cell.options.find((o) => o.model === model);
    return { model, hasPrice: option?.hasPrice ?? false, inputPer1M: option?.inputPer1M ?? null, outputPer1M: option?.outputPer1M ?? null };
  }

  /** The default entry ("Same as chat model", or "Default" for lead discovery) names the model it stands for, so the operator sees what "same" means. */
  sameLabel(group: AiTaskModelGroup, cell: AiTaskModelCell): string {
    return `${group.defaultLabel} (${cell.chatModel || 'not set'})`;
  }

  /** Every model that has no price among the current picks - listed above the save button so it is not missed. */
  get unpriced(): string[] {
    const missing = new Set<string>();
    for (const group of this.groups) {
      for (const cell of group.providers) {
        if (!cell.available) {
          continue;
        }
        const shown = this.shown(group, cell);
        // A group with no model at all (lead discovery before one is chosen) has nothing to price.
        if (shown.model && !shown.hasPrice) {
          missing.add(`${cell.providerLabel} ${shown.model}`);
        }
      }
    }
    return [...missing];
  }

  get presetAbout(): string {
    return this.activePreset ? PRESETS[this.activePreset].about : '';
  }

  /** Fills every dropdown from a quick setup. Nothing is saved until "Save model choices". */
  applyPreset(preset: ModelPreset): void {
    this.activePreset = preset;
    const def = PRESETS[preset];
    for (const group of this.groups) {
      const prefs = group.key === 'Copilot' ? def.copilot : SIMPLE_GROUPS.includes(group.key) ? def.simple : def.smart;
      for (const cell of group.providers) {
        const model = this.chooseModel(cell, prefs[cell.provider] ?? []);
        if (model) {
          this.pick(group, cell, model);
        }
      }
    }
  }

  /** True when this dropdown holds an unsaved pick - shown in green so the operator sees what the quick setup changed. */
  changed(group: AiTaskModelGroup, cell: AiTaskModelCell): boolean {
    return this.draft.has(this.keyOf(group, cell));
  }

  discard(): void {
    this.draft.clear();
    this.activePreset = null;
  }

  save(): void {
    if (!this.dirty || this.saving) {
      return;
    }
    const choices: AiTaskModelChoice[] = [...this.draft.entries()].map(([key, model]) => {
      const [group, provider] = key.split('/');
      return { group, provider: provider as AiProviderId, model };
    });

    this.saving = true;
    this.api.updateTaskModels(choices).subscribe({
      next: (result) => {
        this.apply(result);
        this.draft.clear();
        this.activePreset = null;
        this.saving = false;
        this.notify.success('Model choices saved. They apply from the next request.');
      },
      error: (err) => {
        this.saving = false;
        this.notify.error(err?.error?.message || err?.error?.detail || 'The model choices could not be saved.');
      },
    });
  }

  trackGroup = (_: number, group: AiTaskModelGroup) => group.key;
  trackCell = (_: number, cell: AiTaskModelCell) => cell.provider;

  private load(): void {
    this.api.taskModels().subscribe({
      next: (result) => {
        this.apply(result);
        this.loading = false;
      },
      error: () => {
        this.failed = true;
        this.loading = false;
      },
    });
  }

  private apply(result: AiTaskModels): void {
    this.groups = result.groups;
  }

  /** The first preferred kind that has a model; among several of that kind, the cheapest priced one. */
  private chooseModel(cell: AiTaskModelCell, prefs: RegExp[]): string | null {
    for (const pattern of prefs) {
      const found = cell.options.filter((o) => pattern.test(o.model));
      if (found.length) {
        found.sort((a, b) => (a.hasPrice === b.hasPrice ? (a.inputPer1M ?? 0) - (b.inputPer1M ?? 0) : a.hasPrice ? -1 : 1));
        return found[0].model;
      }
    }
    return null;
  }

  private keyOf(group: AiTaskModelGroup, cell: AiTaskModelCell): string {
    return `${group.key}/${cell.provider}`;
  }
}
