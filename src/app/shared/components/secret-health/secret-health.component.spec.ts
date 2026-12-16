import { TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { of, throwError } from 'rxjs';

import { SecretHealth } from '../../../core/models/platform-whatsapp.model';
import { SecretHealthService } from '../../../core/services/secret-health.service';
import { SharedModule } from '../../shared.module';
import { SecretHealthComponent } from './secret-health.component';

const unhealthy: SecretHealth = {
  unreadableCount: 3,
  unreadableKeys: [],
  keysFolderInsideApp: true,
  message: 'x',
  items: [
    { module: 'razorpay', label: 'Razorpay', affects: 'Payments and wallet recharge', count: 2, keys: ['Live key secret', 'Live webhook secret'] },
    { module: 'tenants', label: 'Tenant WhatsApp', affects: 'Those tenants cannot send', count: 1, keys: ['Token'] },
  ],
};

describe('SecretHealthComponent', () => {
  const create = (result: unknown, module?: string) => {
    TestBed.configureTestingModule({
      imports: [SharedModule, RouterTestingModule],
      providers: [{ provide: SecretHealthService, useValue: { get: () => result } }],
    });
    const fixture = TestBed.createComponent(SecretHealthComponent);
    fixture.componentInstance.module = module;
    fixture.detectChanges();
    return fixture;
  };

  afterEach(() => TestBed.resetTestingModule());

  it('lists every affected place on the dashboard', () => {
    const text = create(of(unhealthy)).nativeElement.textContent as string;
    expect(text).toContain("Saved keys that can't be read");
    expect(text).toContain('Razorpay');
    expect(text).toContain('Tenant WhatsApp');
    expect(text).toContain('Fix now');
  });

  it("shows only that module's keys on its own screen", () => {
    const text = create(of(unhealthy), 'razorpay').nativeElement.textContent as string;
    expect(text).toContain("2 saved keys can't be read any more");
    expect(text).not.toContain('Tenant WhatsApp');
  });

  it('shows nothing for a module with healthy keys, or when the check fails', () => {
    expect((create(of(unhealthy), 'email').nativeElement.textContent as string).trim()).toBe('');
    TestBed.resetTestingModule();
    expect((create(throwError(() => new Error('x'))).nativeElement.textContent as string).trim()).toBe('');
  });
});
