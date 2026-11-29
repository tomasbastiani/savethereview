import { HttpErrorResponse } from '@angular/common/http';
import { AbstractControl, FormGroup } from '@angular/forms';

/**
 * Copies Laravel 422 validation errors into the matching form controls
 * (as a `server` error). Returns true if at least one control got an error.
 */
export function applyServerErrors(form: FormGroup, err: HttpErrorResponse): boolean {
  if (err.status !== 422 || !err.error?.errors) return false;
  let applied = false;
  for (const [field, messages] of Object.entries(err.error.errors as Record<string, string[]>)) {
    const control: AbstractControl | null = form.get(field.split('.')[0]);
    if (control) {
      control.setErrors({ ...(control.errors ?? {}), server: messages[0] });
      control.markAsTouched();
      applied = true;
    }
  }
  return applied;
}
