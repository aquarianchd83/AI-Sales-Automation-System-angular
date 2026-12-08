/** One turn of the Copilot chat, as the API takes it. */
export interface CopilotMessage {
  role: 'user' | 'assistant';
  content: string;
}

/** What POST /copilot/chat answers. `available` is false when no AI is switched on for the platform (the reply then says so in plain words). */
export interface CopilotChatReply {
  reply: string;
  available: boolean;
  /** The parts of the app the answer was based on, e.g. "Leads". */
  sources: string[];
  /** Modules the tenant's plan does not include, e.g. "Campaigns". */
  lockedModules: string[];
}

/** A piece of one line of an answer: plain text or bold. */
export interface CopilotSegment {
  text: string;
  bold: boolean;
}

/** An answer broken into paragraphs and bullet lists, so the screen never has to insert HTML. */
export interface CopilotBlock {
  kind: 'paragraph' | 'list';
  lines: CopilotSegment[][];
}

const BULLET = /^\s*(?:[-*•]|\d+[.)])\s+/;

function segments(line: string): CopilotSegment[] {
  const parts = line.split(/\*\*(.+?)\*\*/g);
  return parts.map((text, i) => ({ text, bold: i % 2 === 1 })).filter((s) => s.text.length > 0);
}

/** Turns the model's text into blocks: "- item" lines become a list, "**word**" becomes bold, blank lines separate paragraphs. */
export function parseCopilotReply(text: string): CopilotBlock[] {
  const blocks: CopilotBlock[] = [];
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    if (!line) {
      continue;
    }
    const isBullet = BULLET.test(raw);
    const content = segments(isBullet ? line.replace(BULLET, '') : line.replace(/^#+\s*/, ''));
    const last = blocks[blocks.length - 1];
    if (isBullet) {
      if (last?.kind === 'list') {
        last.lines.push(content);
      } else {
        blocks.push({ kind: 'list', lines: [content] });
      }
    } else {
      blocks.push({ kind: 'paragraph', lines: [content] });
    }
  }
  return blocks;
}

/** Suggestions shown when the chat is empty. */
export const COPILOT_SUGGESTIONS: string[] = [
  'How many leads did I get this month?',
  'Which campaigns are running now?',
  'Who are my top customers?',
  'Which follow-ups are due today?',
  'How do I create a campaign?',
];

/** Suggestions offered after an answer. */
export const COPILOT_FOLLOW_UPS: string[] = ['Customers who have not replied', 'How do I connect WhatsApp?'];
