import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { AuthService } from '../core/auth.service';
import { errorMessage } from '../core/interceptors';
import { applyServerErrors } from '../shared/form-errors';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, MatCardModule, MatFormFieldModule, MatInputModule, MatButtonModule, MatProgressBarModule],
  template: `
    <div class="auth-page">
      <mat-card class="auth-card">
        @if (loading()) {
          <mat-progress-bar mode="indeterminate" />
        }
        <mat-card-header>
          <mat-card-title>Registrá tu negocio</mat-card-title>
          <mat-card-subtitle>Creá la empresa y tu usuario de dueño</mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          <form [formGroup]="form" (ngSubmit)="submit()">
            <mat-form-field appearance="outline">
              <mat-label>Nombre del negocio</mat-label>
              <input matInput formControlName="company_name" />
              <mat-error>{{ form.controls.company_name.getError('server') ?? 'Obligatorio.' }}</mat-error>
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Tu nombre</mat-label>
              <input matInput formControlName="name" autocomplete="name" />
              <mat-error>{{ form.controls.name.getError('server') ?? 'Obligatorio.' }}</mat-error>
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Mail</mat-label>
              <input matInput type="email" formControlName="email" autocomplete="email" />
              <mat-error>{{ form.controls.email.getError('server') ?? 'Ingresá un mail válido.' }}</mat-error>
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Contraseña</mat-label>
              <input matInput type="password" formControlName="password" autocomplete="new-password" />
              <mat-hint>Mínimo 8 caracteres.</mat-hint>
              <mat-error>{{ form.controls.password.getError('server') ?? 'Mínimo 8 caracteres.' }}</mat-error>
            </mat-form-field>
            @if (error()) {
              <p class="error" role="alert">{{ error() }}</p>
            }
            <button mat-flat-button color="primary" type="submit" [disabled]="form.invalid || loading()">Crear cuenta</button>
          </form>
        </mat-card-content>
        <mat-card-actions>
          <a mat-button routerLink="/login">Ya tengo cuenta</a>
        </mat-card-actions>
      </mat-card>
    </div>
  `,
})
export class RegisterComponent {
  private auth = inject(AuthService);
  private router = inject(Router);

  loading = signal(false);
  error = signal<string | null>(null);

  form = inject(FormBuilder).nonNullable.group({
    company_name: ['', [Validators.required, Validators.maxLength(120)]],
    name: ['', [Validators.required, Validators.maxLength(120)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  submit(): void {
    if (this.form.invalid) return;
    this.loading.set(true);
    this.error.set(null);
    this.auth.register(this.form.getRawValue()).subscribe({
      next: () => this.router.navigateByUrl('/sucursales'),
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        if (!applyServerErrors(this.form, err)) this.error.set(errorMessage(err));
      },
    });
  }
}
