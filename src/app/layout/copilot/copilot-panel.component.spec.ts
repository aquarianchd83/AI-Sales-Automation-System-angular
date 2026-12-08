import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { RouterTestingModule } from '@angular/router/testing';
import { of, throwError } from 'rxjs';

import { CopilotChatReply } from '../../core/models/copilot.model';
import { CopilotService } from '../../core/services/copilot.service';
import { CopilotPanelComponent } from './copilot-panel.component';

describe('CopilotPanelComponent', () => {
  let chat: jasmine.Spy;
  let fixture: ComponentFixture<CopilotPanelComponent>;
  let el: HTMLElement;

  const reply = (over: Partial<CopilotChatReply> = {}): CopilotChatReply => ({ reply: 'You have **3** leads.', available: true, sources: ['Leads'], lockedModules: [], ...over });

  beforeEach(() => {
    chat = jasmine.createSpy('chat').and.returnValue(of(reply()));
    TestBed.configureTestingModule({
      imports: [CopilotPanelComponent, NoopAnimationsModule, RouterTestingModule],
      providers: [{ provide: CopilotService, useValue: { chat } }],
    });
    fixture = TestBed.createComponent(CopilotPanelComponent);
    el = fixture.nativeElement;
    fixture.detectChanges();
  });

  it('starts with a greeting, suggestions and the read-only note', () => {
    expect(el.textContent).toContain('Hi! I can answer questions');
    expect(el.querySelectorAll('.chip').length).toBe(5);
    expect(el.textContent).toContain('Copilot only reads your data. It cannot send messages or change anything.');
  });

  it('sends a clicked suggestion with the chat so far and shows the answer', () => {
    (el.querySelector('.chip') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(chat).toHaveBeenCalledWith([{ role: 'user', content: 'How many leads did I get this month?' }]);
    expect(el.querySelector('.bubble--assistant b')?.textContent).toBe('3');

    fixture.componentInstance.ask('And last month?');
    expect(chat.calls.mostRecent().args[0].length).toBe(3);
  });

  it('shows a plain message when the call fails, and New chat clears it', () => {
    chat.and.returnValue(throwError(() => new Error('x')));
    fixture.componentInstance.ask('hello');
    fixture.detectChanges();
    expect(el.textContent).toContain('Sorry, I could not answer that just now.');
    fixture.componentInstance.newChat();
    fixture.detectChanges();
    expect(el.textContent).toContain('Hi! I can answer questions');
  });

  it('shows the upgrade note only for a locked module the question is about', () => {
    chat.and.returnValue(of(reply({ reply: 'Campaigns need an upgrade.', lockedModules: ['Campaigns', 'Content Studio'] })));
    fixture.componentInstance.ask('Show my campaigns');
    fixture.detectChanges();
    const notes = el.querySelectorAll('.lock');
    expect(notes.length).toBe(1);
    expect(notes[0].textContent).toContain('Campaigns is not in your current plan.');
  });

  it('does not send an empty question', () => {
    fixture.componentInstance.ask('   ');
    expect(chat).not.toHaveBeenCalled();
  });
});
