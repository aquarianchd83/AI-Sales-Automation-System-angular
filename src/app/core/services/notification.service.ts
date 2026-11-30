import { Injectable } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';

/**
 * App-wide toasts. They do not auto-hide: each one stays until the user clicks "Dismiss",
 * so a message is never missed while the user is looking elsewhere.
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  constructor(private readonly snackBar: MatSnackBar) {}

  success(message: string): void {
    this.open(message, 'snack-success');
  }

  error(message: string): void {
    this.open(message, 'snack-error');
  }

  info(message: string): void {
    this.open(message, 'snack-info');
  }

  private open(message: string, panelClass: string): void {
    this.snackBar.open(message, 'Dismiss', {
      panelClass: [panelClass],
      horizontalPosition: 'right',
      verticalPosition: 'top',
    });
  }
}
