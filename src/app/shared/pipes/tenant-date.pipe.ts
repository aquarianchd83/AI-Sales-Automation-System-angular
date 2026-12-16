import { Pipe, PipeTransform } from '@angular/core';

import { TenantTimezoneService } from '../../core/services/tenant-timezone.service';
import { formatTenantDateTime } from '../../core/utils/tenant-time';

/**
 * Shows a time in the business's own timezone with its label: "16 Dec 2026, 5:00 PM IST". Use `'date'` for the day alone.
 * The business's timezone, not the browser's or the signed-in person's, so everyone in the business reads the same time.
 */
@Pipe({ name: 'tenantDate' })
export class TenantDatePipe implements PipeTransform {
  constructor(private readonly tenantTimezone: TenantTimezoneService) {}

  transform(value: string | Date | null | undefined, mode: 'datetime' | 'date' = 'datetime'): string {
    return formatTenantDateTime(value, this.tenantTimezone.timezone, mode === 'date');
  }
}
