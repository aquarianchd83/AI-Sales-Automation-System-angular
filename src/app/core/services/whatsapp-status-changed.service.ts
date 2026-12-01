import { Injectable } from '@angular/core';
import { Observable, Subject } from 'rxjs';

/** Told whenever a WhatsApp connection is saved, verified, switched or connected, so the top-bar icon reads the new state straight away
 * instead of waiting for the next page change. */
@Injectable({ providedIn: 'root' })
export class WhatsAppStatusChangedService {
  private readonly subject = new Subject<void>();
  readonly changed$: Observable<void> = this.subject.asObservable();

  notify(): void {
    this.subject.next();
  }
}
