import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSelectModule } from '@angular/material/select';
import { Branch, User } from '../../core/models';
import { UsersService } from '../../core/resources.service';
import { applyServerErrors } from '../../shared/form-errors';
import { errorMessage } from '../../core/interceptors';

export interface UserDialogData {
  user: User | null;
  branches: Branch[];
}

@Component({
  selector: 'app-user-dialog',
  standalone: true,
  imports: [ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatButtonModule, MatSlideToggleModule, MatSelectModule],
  template: `
    <h2 mat-dialog-title>{{ data.user ? 'Editar encargado' : 'Nuevo encargado' }}</h2>
    <mat-dialog-content>
      <form [formGroup]="form" class="dialog-form" id="user-form" (ngSubmit)="save()">
        <mat-form-field appearance="outline">
          <mat-label>Nombre</mat-label>
          <input matInput formControlName="name" />
          <mat-error>{{ form.controls.name.getError('server') ?? 'Obligatorio.' }}</mat-error>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Mail</mat-label>
          <input matInput type="email" formControlName="email" />
          <mat-error>{{ form.controls.email.getError('server') ?? 'Ingresá un mail válido.' }}</mat-error>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>{{ data.user ? 'Nueva contraseña (opcional)' : 'Contraseña inicial' }}</mat-label>
          <input matInput type="password" formControlName="password" autocomplete="new-password" />
          <mat-hint>Mínimo 8 caracteres. Compartila con el encargado por un canal seguro.</mat-hint>
          <mat-error>{{ form.controls.password.getError('server') ?? 'Mínimo 8 caracteres.' }}</mat-error>
        </mat-form-field>
        @if (!isOwnerAccount) {
          <mat-form-field appearance="outline">
            <mat-label>Sucursales a cargo</mat-label>
            <mat-select formControlName="branch_ids" multiple>
              @for (b of data.branches; track b.id) {
                <mat-option [value]="b.id">{{ b.name }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          <mat-slide-toggle formControlName="is_active">Usuario activo</mat-slide-toggle>
        }
        @if (error()) {
          <p class="error">{{ error() }}</p>
        }
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close>Cancelar</button>
      <button mat-flat-button color="primary" type="submit" form="user-form" [disabled]="form.invalid || saving()">Guardar</button>
    </mat-dialog-actions>
  `,
})
export class UserDialogComponent {
  data = inject<UserDialogData>(MAT_DIALOG_DATA);
  private ref = inject(MatDialogRef<UserDialogComponent>);
  private api = inject(UsersService);

  isOwnerAccount = this.data.user?.role === 'owner';
  saving = signal(false);
  error = signal<string | null>(null);

  form = inject(FormBuilder).nonNullable.group({
    name: [this.data.user?.name ?? '', [Validators.required, Validators.maxLength(120)]],
    email: [this.data.user?.email ?? '', [Validators.required, Validators.email]],
    password: ['', this.data.user ? [Validators.minLength(8)] : [Validators.required, Validators.minLength(8)]],
    branch_ids: [(this.data.user?.branches ?? []).map((b) => b.id)],
    is_active: [this.data.user?.is_active ?? true],
  });

  save(): void {
    if (this.form.invalid) return;
    this.saving.set(true);
    this.error.set(null);
    const v = this.form.getRawValue();
    const payload: Partial<User> & { password?: string; branch_ids?: number[] } = { name: v.name, email: v.email };
    if (v.password) payload.password = v.password;
    if (!this.isOwnerAccount) {
      payload.branch_ids = v.branch_ids;
      payload.is_active = v.is_active;
    }
    const req = this.data.user
      ? this.api.update(this.data.user.id, payload)
      : this.api.create({ ...payload, password: v.password, branch_ids: v.branch_ids });
    req.subscribe({
      next: (u) => this.ref.close(u),
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        if (!applyServerErrors(this.form, err)) this.error.set(errorMessage(err));
      },
    });
  }
}
