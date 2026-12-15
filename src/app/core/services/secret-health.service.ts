import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { SecretHealth } from '../models/platform-whatsapp.model';

/** Saved keys the server can no longer read (its encryption key folder was lost, e.g. during an update). Platform admins only. */
@Injectable({ providedIn: 'root' })
export class SecretHealthService {
  constructor(private readonly http: HttpClient) {}

  get(): Observable<SecretHealth> {
    return this.http.get<SecretHealth>(`${environment.apiBaseUrl}/platform/secret-health`);
  }
}
