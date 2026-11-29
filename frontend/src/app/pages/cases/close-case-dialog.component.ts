import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { CaseStatus, STATUS_LABELS } from '../../core/models';

@Component({
  selector: 'app-close-case-dialog',
  standalone: true,
  imports: [FormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatButtonModule],
  template: `
    <h2 mat-dialog-title>Marcar como "{{ labels[data.status] }}"</h2>
    <mat-dialog-content>
      <p class="muted">Contá brevemente qué se hizo y cómo terminó. Queda en el historial del caso.</p>
      <mat-form-field appearance="outline" class="full">
        <mat-label>Resumen de la resolución</mat-label>
        <textarea matInput rows="4" maxlength="2000" [(ngModel)]="summary" cdkFocusInitial></textarea>
      </mat-form-field>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close>Cancelar</button>
      <button mat-flat-button color="primary" [disabled]="!summary.trim()" [mat-dialog-close]="summary.trim()">Cerrar caso</button>
    </mat-dialog-actions>
  `,
  styles: `.full { width: 100%; min-width: min(460px, 75vw); }`,
})
export class CloseCaseDialogComponent {
  data = inject<{ status: CaseStatus }>(MAT_DIALOG_DATA);
  labels: Record<string, string> = STATUS_LABELS;
  summary = '';
}
