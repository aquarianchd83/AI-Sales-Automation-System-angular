import { parseCopilotReply } from './copilot.model';

describe('parseCopilotReply', () => {
  it('turns bullet lines into one list and keeps paragraphs apart', () => {
    const blocks = parseCopilotReply('You got **42 new leads**.\n\n- 28 from Lead Discovery\n- 9 from WhatsApp\nThanks');
    expect(blocks.map((b) => b.kind)).toEqual(['paragraph', 'list', 'paragraph']);
    expect(blocks[1].lines.length).toBe(2);
    expect(blocks[0].lines[0]).toEqual([
      { text: 'You got ', bold: false },
      { text: '42 new leads', bold: true },
      { text: '.', bold: false },
    ]);
  });

  it('never produces markup: html stays plain text', () => {
    const blocks = parseCopilotReply('<img src=x onerror=alert(1)>');
    expect(blocks[0].lines[0][0].text).toBe('<img src=x onerror=alert(1)>');
  });

  it('drops heading marks and ignores empty text', () => {
    expect(parseCopilotReply('## Summary')[0].lines[0][0].text).toBe('Summary');
    expect(parseCopilotReply('  \n ')).toEqual([]);
  });
});
