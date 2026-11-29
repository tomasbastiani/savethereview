import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSelectModule } from '@angular/material/select';
import { Branch } from '../../core/models';
import { BranchesService } from '../../core/resources.service';
import { applyServerErrors } from '../../shared/form-errors';
import { errorMessage } from '../../core/interceptors';

export interface BranchDialogData {
  branch: Branch | null;
  companyThreshold: number;
}

@Component({
  selector: 'app-branch-dialog',
  standalone: true,
  imports: [ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatButtonModule, MatSlideToggleModule, MatSelectModule],
  template: `
    <h2 mat-dialog-title>{{ data.branch ? 'Editar sucursal' : 'Nueva sucursal' }}</h2>
    <mat-dialog-content>
      <form [formGroup]="form" class="dialog-form" id="branch-form" (ngSubmit)="save()">
        <mat-form-field appearance="outline">
          <mat-label>Nombre</mat-label>
          <input matInput formControlName="name" />
          <mat-error>{{ form.controls.name.getError('server') ?? 'Obligatorio.' }}</mat-error>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Código</mat-label>
          <input matInput formControlName="code" placeholder="PAL" />
          <mat-hint>Identificador corto, único en tu empresa.</mat-hint>
          <mat-error>{{ form.controls.code.getError('server') ?? 'Obligatorio (letras, números o guiones).' }}</mat-error>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Dirección</mat-label>
          <input matInput formControlName="address" />
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Link para dejar reseña en Google</mat-label>
          <input matInput formControlName="google_review_url" placeholder="https://g.page/r/.../review" />
          <mat-hint>Se muestra a todos los clientes al terminar, sin importar el puntaje.</mat-hint>
          <mat-error>{{ form.controls.google_review_url.getError('server') ?? 'Tiene que ser un link https://' }}</mat-error>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Umbral de calificación baja</mat-label>
          <mat-select formControlName="low_score_threshold">
            <mat-option [value]="null">Usar el de la empresa ({{ data.companyThreshold }} o menos)</mat-option>
            @for (n of [1, 2, 3, 4]; track n) {
              <mat-option [value]="n">{{ n }} o menos</mat-option>
            }
          </mat-select>
          <mat-hint>Las calificaciones con este puntaje o menos abren un caso de recuperación.</mat-hint>
        </mat-form-field>
        <mat-slide-toggle formControlName="is_active">Sucursal activa (el QR funciona)</mat-slide-toggle>
        @if (error()) {
          <p class="error">{{ error() }}</p>
        }
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close>Cancelar</button>
      <button mat-flat-button color="primary" type="submit" form="branch-form" [disabled]="form.invalid || saving()">Guardar</button>
    </mat-dialog-actions>
  `,
})
export class BranchDialogComponent {
  data = inject<BranchDialogData>(MAT_DIALOG_DATA);
  private ref = inject(MatDialogRef<BranchDialogComponent>);
  private api = inject(BranchesService);

  saving = signal(false);
  error = signal<string | null>(null);

  form = inject(FormBuilder).group({
    name: [this.data.branch?.name ?? '', [Validators.required, Validators.maxLength(120)]],
    code: [this.data.branch?.code ?? '', [Validators.required, Validators.pattern(/^[A-Za-z0-9_-]+$/)]],
    address: [this.data.branch?.address ?? ''],
    google_review_url: [this.data.branch?.google_review_url ?? '', Validators.pattern(/^https:\/\/.+/i)],
    low_score_threshold: [this.data.branch?.low_score_threshold ?? null],
    is_active: [this.data.branch?.is_active ?? true],
  });

  save(): void {
    if (this.form.invalid) return;
    this.saving.set(true);
    this.error.set(null);
    const v = this.form.getRawValue();
    const payload = {
      ...v,
      address: v.address || null,
      google_review_url: v.google_review_url || null,
    } as Partial<Branch>;
    const req = this.data.branch ? this.api.update(this.data.branch.id, payload) : this.api.create(payload);
    req.subscribe({
      next: (b) => this.ref.close(b),
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        if (!applyServerErrors(this.form, err)) this.error.set(errorMessage(err));
      },
    });
  }
}
