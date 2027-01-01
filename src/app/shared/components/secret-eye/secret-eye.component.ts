import { Component, Input } from '@angular/core';

/**
 * Eye button for a secret text box, used as a form-field suffix: `<input #k matInput type="password"> <app-secret-eye matSuffix [target]="k">`.
 * It only switches the box between dots and plain text for what is typed; stored secrets are never sent to the browser.
 */
@Component({
  selector: 'app-secret-eye',
  template: `
    <button mat-icon-button type="button" (click)="toggle()"
      [attr.aria-label]="shown ? 'Hide what you typed' : 'Show what you typed'"
      [matTooltip]="shown ? 'Hide what you typed' : 'Show what you typed'">
      <mat-icon>{{ shown ? 'visibility' : 'visibility_off' }}</mat-icon>
    </button>`,
})
export class SecretEyeComponent {
  @Input() target!: HTMLInputElement;
  shown = false;

  toggle(): void {
    this.shown = !this.shown;
    this.target.type = this.shown ? 'text' : 'password';
  }
}
