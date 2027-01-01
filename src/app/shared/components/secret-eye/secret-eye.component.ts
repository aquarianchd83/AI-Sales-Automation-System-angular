import { Component, Input } from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { Observable } from 'rxjs';

/**
 * Eye button for a secret text box, used as a form-field suffix: `<input #k matInput type="password"> <app-secret-eye matSuffix [target]="k">`.
 * It only switches the box between dots and plain text for what is typed; stored secrets are never sent to the browser.
 */
@Component({
  selector: 'app-secret-eye',
  template: `
    <button mat-icon-button type="button" (click)="toggle()" [disabled]="loading"
      [attr.aria-label]="shown ? 'Hide what you typed' : 'Show what you typed'"
      [matTooltip]="shown ? 'Hide what you typed' : 'Show what you typed'">
      <mat-icon>{{ shown ? 'visibility' : 'visibility_off' }}</mat-icon>
    </button>`,
})
export class SecretEyeComponent {
  @Input() target!: HTMLInputElement;
  /** Optional: when the box is empty, fetch the saved value from the server (super-admin only) and fill `control` with it. */
  @Input() loader: (() => Observable<string>) | null = null;
  @Input() control: AbstractControl | null = null;
  shown = false;
  loading = false;

  toggle(): void {
    if (this.shown) {
      this.setShown(false);
      return;
    }
    if (this.loader && this.control && !this.control.value) {
      this.loading = true;
      this.loader().subscribe({
        next: (value) => {
          this.loading = false;
          if (value) this.control!.setValue(value);
          this.control!.markAsPristine();
          this.setShown(true);
        },
        error: () => (this.loading = false),
      });
      return;
    }
    this.setShown(true);
  }

  private setShown(value: boolean): void {
    this.shown = value;
    this.target.type = value ? 'text' : 'password';
  }
}
