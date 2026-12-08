import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { CopilotChatReply, CopilotMessage } from '../models/copilot.model';

/** The in-app Copilot: read-only answers about the signed-in business's own data (POST /copilot/chat). */
@Injectable({ providedIn: 'root' })
export class CopilotService {
  private readonly baseUrl = `${environment.apiBaseUrl}/copilot`;

  constructor(private readonly http: HttpClient) {}

  chat(messages: CopilotMessage[]): Observable<CopilotChatReply> {
    return this.http.post<CopilotChatReply>(`${this.baseUrl}/chat`, { messages });
  }
}
