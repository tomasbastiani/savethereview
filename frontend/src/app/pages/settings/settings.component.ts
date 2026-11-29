import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { forkJoin } from 'rxjs';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { CompanyService, FeedbackReasonsService } from '../../core/resources.service';
import { AuthService } from '../../core/auth.service';
import { FeedbackReason } from '../../core/models';
import { applyServerErrors } from '../../shared/form-errors';
import { errorMessage } from '../../core/interceptors';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    FormsModule,
    DragDropModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatSlideToggleModule,
    MatProgressBarModule,
  ],
  template: `
    <div class="page-header"><h1>Configuración</h1></div>
    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    } @else {
      <div class="grid">
        <mat-card>
          <mat-card-header><mat-card-title>Empresa</mat-card-title></mat-card-header>
          <mat-card-content>
            <form [formGroup]="form" class="dialog-form" (ngSubmit)="saveCompany()">
              <mat-form-field appearance="outline">
                <mat-label>Nombre del negocio</mat-label>
                <input matInput formControlName="name" />
                <mat-error>{{ form.controls.name.getError('server') ?? 'Obligatorio.' }}</mat-error>
              </mat-form-field>
              <mat-form-field appearance="outline">
                <mat-label>Calificación baja por defecto</mat-label>
                <mat-select formControlName="low_score_threshold">
                  @for (n of [1, 2, 3, 4]; track n) {
                    <mat-option [value]="n">{{ n }} estrella{{ n > 1 ? 's' : '' }} o menos</mat-option>
                  }
                </mat-select>
                <mat-hint>Cada sucursal puede tener su propio umbral.</mat-hint>
              </mat-form-field>
              <mat-form-field appearance="outline">
                <mat-label>Escalar casos sin respuesta después de (minutos)</mat-label>
                <input matInput type="number" min="5" max="10080" formControlName="escalation_minutes" />
                <mat-hint>Si nadie responde un caso en este tiempo, se avisa a los dueños.</mat-hint>
                <mat-error>{{ form.controls.escalation_minutes.getError('server') ?? 'Entre 5 y 10080 minutos.' }}</mat-error>
              </mat-form-field>
              <div><button mat-flat-button color="primary" [disabled]="form.invalid || saving()">Guardar</button></div>
            </form>
          </mat-card-content>
        </mat-card>

        <mat-card>
          <mat-card-header>
            <mat-card-title>Motivos de queja</mat-card-title>
            <mat-card-subtitle>Los clientes los ven como opciones al calificar. Arrastrá para ordenar.</mat-card-subtitle>
          </mat-card-header>
          <mat-card-content>
            <div cdkDropList (cdkDropListDropped)="drop($event)" class="reasons">
              @for (r of reasons(); track r.id) {
                <div class="reason" cdkDrag>
                  <mat-icon cdkDragHandle class="handle">drag_indicator</mat-icon>
                  <span class="label" [class.inactive]="!r.is_active">{{ r.label }}</span>
                  <mat-slide-toggle [checked]="r.is_active" (change)="toggle(r, $event.checked)" aria-label="Activo" />
                  <button mat-icon-button (click)="removeReason(r)" aria-label="Borrar motivo"><mat-icon>delete</mat-icon></button>
                </div>
              } @empty {
                <p class="muted">No hay motivos cargados.</p>
              }
            </div>
            <form class="add-reason" (ngSubmit)="addReason()">
              <mat-form-field appearance="outline">
                <mat-label>Nuevo motivo</mat-label>
                <input matInput [(ngModel)]="newReason" name="newReason" maxlength="100" />
              </mat-form-field>
              <button mat-stroked-button type="submit" [disabled]="!newReason.trim()">Agregar</button>
            </form>
          </mat-card-content>
        </mat-card>
      </div>
    }
  `,
  styles: `
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 16px; align-items: start; }
    .reasons { display: flex; flex-direction: column; gap: 4px; margin: 8px 0; }
    .reason { display: flex; align-items: center; gap: 8px; padding: 4px 8px; background: #fafafa; border-radius: 4px; }
    .reason .label { flex: 1; }
    .reason .inactive { text-decoration: line-through; color: rgba(0,0,0,.4); }
    .handle { cursor: move; color: rgba(0,0,0,.4); }
    .add-reason { display: flex; gap: 8px; align-items: baseline; }
    .add-reason mat-form-field { flex: 1; }
  `,
})
export class SettingsComponent implements OnInit {
  private companyApi = inject(CompanyService);
  private reasonsApi = inject(FeedbackReasonsService);
  private auth = inject(AuthService);
  private snack = inject(MatSnackBar);

  loading = signal(true);
  saving = signal(false);
  reasons = signal<FeedbackReason[]>([]);
  newReason = '';

  form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    low_score_threshold: [3, Validators.required],
    escalation_minutes: [120, [Validators.required, Validators.min(5), Validators.max(10080)]],
  });

  ngOnInit(): void {
    forkJoin([this.companyApi.get(), this.reasonsApi.list()]).subscribe({
      next: ([company, reasons]) => {
        this.form.patchValue(company);
        this.reasons.set(reasons);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  saveCompany(): void {
    if (this.form.invalid) return;
    this.saving.set(true);
    this.companyApi.update(this.form.getRawValue()).subscribe({
      next: (c) => {
        this.saving.set(false);
        this.auth.setCompany(c);
        this.snack.open('Configuración guardada.');
      },
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        if (!applyServerErrors(this.form, err)) this.snack.open(errorMessage(err));
      },
    });
  }

  addReason(): void {
    const label = this.newReason.trim();
    if (!label) return;
    this.reasonsApi.create({ label }).subscribe({
      next: (r) => {
        this.reasons.update((list) => [...list, r]);
        this.newReason = '';
      },
      error: (err: HttpErrorResponse) => this.snack.open(errorMessage(err)),
    });
  }

  toggle(r: FeedbackReason, active: boolean): void {
    this.reasonsApi.update(r.id, { is_active: active }).subscribe((u) => this.replace(u));
  }

  removeReason(r: FeedbackReason): void {
    this.reasonsApi.delete(r.id).subscribe({
      next: () => this.reasons.update((list) => list.filter((x) => x.id !== r.id)),
      error: (err: HttpErrorResponse) => {
        if (err.status === 422) this.snack.open(errorMessage(err), 'Cerrar', { duration: 7000 });
      },
    });
  }

  drop(event: CdkDragDrop<FeedbackReason[]>): void {
    if (event.previousIndex === event.currentIndex) return;
    const list = [...this.reasons()];
    moveItemInArray(list, event.previousIndex, event.currentIndex);
    this.reasons.set(list);
    forkJoin(list.map((r, i) => this.reasonsApi.update(r.id, { sort_order: (i + 1) * 10 }))).subscribe();
  }

  private replace(updated: FeedbackReason): void {
    this.reasons.update((list) => list.map((r) => (r.id === updated.id ? updated : r)));
  }
}
