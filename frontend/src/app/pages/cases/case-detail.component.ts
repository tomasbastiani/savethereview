import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { CaseDetail, CasesService } from '../../core/cases.service';
import { CaseStatus, STATUS_LABELS } from '../../core/models';
import { StarsComponent } from '../../shared/stars.component';
import { TimeAgoPipe } from '../../shared/time-ago.pipe';
import { CloseCaseDialogComponent } from './close-case-dialog.component';
import { ConfirmDialogComponent, ConfirmData } from '../../shared/confirm-dialog.component';
import { errorMessage } from '../../core/interceptors';

@Component({
  selector: 'app-case-detail',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatDialogModule,
    MatProgressBarModule,
    StarsComponent,
    TimeAgoPipe,
  ],
  template: `
    <a mat-button routerLink="/casos"><mat-icon>arrow_back</mat-icon> Volver a casos</a>

    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    } @else if (notFound()) {
      <div class="empty-state">
        <mat-icon>search_off</mat-icon>
        <p>No encontramos este caso o no tenés acceso.</p>
      </div>
    }
    @if (!loading() && detail(); as d) {
      <div class="page-header">
        <h1>
          Caso #{{ d.data.id }} · {{ d.data.branch.name }}
        </h1>
        <div>
          <span class="status-chip status-{{ d.data.status }}">{{ labels[d.data.status] }}</span>
          @if (d.data.escalated_at) {
            <span class="badge-escalated"><mat-icon inline>priority_high</mat-icon>Escalado</span>
          }
        </div>
      </div>
      <p class="muted">Abierto {{ d.data.created_at | timeAgo }} · {{ d.data.created_at | date: 'dd/MM/yyyy HH:mm' }}</p>

      <div class="grid">
        <div class="col">
          <mat-card>
            <mat-card-header><mat-card-title>Calificación</mat-card-title></mat-card-header>
            <mat-card-content>
              <div class="big-stars"><app-stars [score]="d.data.rating.score" /></div>
              <p><strong>Motivo:</strong> {{ d.data.rating.reason?.label ?? 'Sin motivo' }}</p>
              <blockquote>{{ d.data.rating.comment || 'El cliente no dejó comentario.' }}</blockquote>
            </mat-card-content>
          </mat-card>

          <mat-card>
            <mat-card-header><mat-card-title>Contacto</mat-card-title></mat-card-header>
            <mat-card-content>
              @if (hasContact()) {
                <p>
                  <strong>{{ d.data.rating.contact_name || 'Sin nombre' }}</strong>
                  @if (d.data.rating.contact_consent) {
                    <span class="muted small"> · aceptó que lo contacten</span>
                  }
                </p>
                <div class="contact-actions">
                  @if (d.data.rating.contact_email; as email) {
                    <a mat-stroked-button [href]="'mailto:' + email"><mat-icon>mail</mat-icon> {{ email }}</a>
                  }
                  @if (d.data.rating.contact_phone; as phone) {
                    <a mat-stroked-button [href]="'tel:' + phone"><mat-icon>call</mat-icon> {{ phone }}</a>
                    <a mat-stroked-button [href]="whatsappUrl()" target="_blank" rel="noopener"><mat-icon>chat</mat-icon> WhatsApp</a>
                  }
                </div>
              } @else {
                <p class="muted">El cliente no dejó datos de contacto. Registrá igual lo que se haga (por ejemplo, hablar con el equipo).</p>
              }
            </mat-card-content>
          </mat-card>

          <mat-card>
            <mat-card-header><mat-card-title>Notas</mat-card-title></mat-card-header>
            <mat-card-content>
              @for (n of d.data.notes; track n.id) {
                <div class="note">
                  <div class="note-meta">{{ n.user?.name ?? 'Usuario eliminado' }} · {{ n.created_at | date: 'dd/MM/yyyy HH:mm' }}</div>
                  <div class="note-body">{{ n.body }}</div>
                </div>
              } @empty {
                <p class="muted">Todavía no hay notas.</p>
              }
              <form (ngSubmit)="addNote()" class="note-form">
                <mat-form-field appearance="outline" class="full">
                  <mat-label>Agregar una nota</mat-label>
                  <textarea matInput rows="3" [(ngModel)]="noteBody" name="note" maxlength="5000" placeholder="Ej.: Llamé al cliente, le ofrecimos disculpas…"></textarea>
                </mat-form-field>
                <button mat-flat-button color="primary" [disabled]="!noteBody.trim() || busy()">Guardar nota</button>
              </form>
            </mat-card-content>
          </mat-card>
        </div>

        <div class="col">
          <mat-card>
            <mat-card-header><mat-card-title>Estado</mat-card-title></mat-card-header>
            <mat-card-content>
              @if (d.data.resolution_summary) {
                <p><strong>Resolución:</strong> {{ d.data.resolution_summary }}</p>
              }
              <div class="actions">
                @for (t of nextStatuses(); track t) {
                  <button mat-stroked-button [disabled]="busy()" (click)="changeStatus(t)">
                    {{ t === 'open' ? 'Reabrir caso' : 'Marcar ' + labels[t].toLowerCase() }}
                  </button>
                } @empty {
                  <p class="muted">Caso cerrado. Solo el dueño puede reabrirlo.</p>
                }
              </div>
            </mat-card-content>
          </mat-card>

          <mat-card>
            <mat-card-header><mat-card-title>Asignado a</mat-card-title></mat-card-header>
            <mat-card-content>
              <mat-form-field appearance="outline" class="full">
                <mat-label>Responsable</mat-label>
                <mat-select [ngModel]="d.data.assigned_user?.id ?? null" (selectionChange)="assign($event.value)" [disabled]="busy()">
                  @if (!d.data.assigned_user) {
                    <mat-option [value]="null" disabled>Sin asignar</mat-option>
                  }
                  @for (u of d.meta.assignable_users; track u.id) {
                    <mat-option [value]="u.id">{{ u.name }}{{ u.role === 'owner' ? ' (dueño)' : '' }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              @if (d.data.first_response_at) {
                <p class="muted small">Primera respuesta: {{ d.data.first_response_at | date: 'dd/MM/yyyy HH:mm' }}</p>
              } @else {
                <p class="muted small">Todavía sin respuesta.</p>
              }
            </mat-card-content>
          </mat-card>

          <mat-card>
            <mat-card-header><mat-card-title>Historial</mat-card-title></mat-card-header>
            <mat-card-content>
              <ol class="history">
                @for (h of d.data.history; track h.id) {
                  <li>
                    <span class="status-chip status-{{ h.to_status }}">{{ labels[h.to_status] }}</span>
                    <span class="muted small">
                      {{ h.from_status ? 'desde ' + labels[h.from_status].toLowerCase() : 'caso abierto' }}
                      · {{ h.user?.name ?? 'Sistema' }} · {{ h.created_at | date: 'dd/MM/yyyy HH:mm' }}
                    </span>
                  </li>
                }
              </ol>
            </mat-card-content>
          </mat-card>
        </div>
      </div>
    }
  `,
  styles: `
    .grid { display: grid; grid-template-columns: 3fr 2fr; gap: 16px; align-items: start; }
    .col { display: flex; flex-direction: column; gap: 16px; }
    @media (max-width: 900px) { .grid { grid-template-columns: 1fr; } }
    .big-stars { font-size: 28px; margin: 8px 0; }
    blockquote { margin: 8px 0; padding: 8px 12px; background: #fafafa; border-left: 3px solid #c5cae9; white-space: pre-wrap; }
    .contact-actions, .actions { display: flex; flex-wrap: wrap; gap: 8px; }
    .note { padding: 8px 0; border-bottom: 1px solid #eee; }
    .note-meta { font-size: 12px; color: rgba(0,0,0,.6); }
    .note-body { white-space: pre-wrap; }
    .note-form { margin-top: 12px; }
    .full { width: 100%; }
    .small { font-size: 12px; }
    .history { padding-left: 18px; margin: 0; }
    .history li { margin-bottom: 8px; }
    .badge-escalated { margin-left: 6px; }
  `,
})
export class CaseDetailComponent implements OnInit {
  private api = inject(CasesService);
  private dialog = inject(MatDialog);
  private snack = inject(MatSnackBar);

  id = input.required<string>();

  labels: Record<string, string> = STATUS_LABELS;
  detail = signal<CaseDetail | null>(null);
  loading = signal(true);
  notFound = signal(false);
  busy = signal(false);
  noteBody = '';

  hasContact = computed(() => {
    const r = this.detail()?.data.rating;
    return !!(r?.contact_name || r?.contact_email || r?.contact_phone);
  });

  nextStatuses = computed<CaseStatus[]>(() => {
    const d = this.detail();
    if (!d) return [];
    return d.meta.transitions.filter((t) => t !== 'open' || d.meta.can_reopen);
  });

  whatsappUrl = computed(() => {
    const phone = (this.detail()?.data.rating.contact_phone ?? '').replace(/\D/g, '');
    return `https://wa.me/${phone}`;
  });

  ngOnInit(): void {
    this.api.get(Number(this.id())).subscribe({
      next: (d) => {
        this.detail.set(d);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.notFound.set(err.status === 404 || err.status === 403);
      },
    });
  }

  addNote(): void {
    const body = this.noteBody.trim();
    if (!body) return;
    this.run(this.api.addNote(this.caseId, body), 'Nota guardada.', () => (this.noteBody = ''));
  }

  changeStatus(status: CaseStatus): void {
    if (status === 'resolved' || status === 'unresolved') {
      this.dialog
        .open(CloseCaseDialogComponent, { data: { status } })
        .afterClosed()
        .subscribe((summary?: string) => {
          if (summary) this.run(this.api.changeStatus(this.caseId, status, summary), 'Caso cerrado.');
        });
    } else if (status === 'open') {
      const data: ConfirmData = { title: 'Reabrir caso', message: 'El caso vuelve a estado "Abierto" y se borra el resumen de resolución.', confirmText: 'Reabrir' };
      this.dialog
        .open(ConfirmDialogComponent, { data })
        .afterClosed()
        .subscribe((ok) => ok && this.run(this.api.changeStatus(this.caseId, status), 'Caso reabierto.'));
    } else {
      this.run(this.api.changeStatus(this.caseId, status), 'Estado actualizado.');
    }
  }

  assign(userId: number): void {
    this.run(this.api.assign(this.caseId, userId), 'Caso reasignado.');
  }

  private get caseId(): number {
    return this.detail()!.data.id;
  }

  private run(req: ReturnType<CasesService['get']>, message: string, after?: () => void): void {
    this.busy.set(true);
    req.subscribe({
      next: (d) => {
        this.detail.set(d);
        this.busy.set(false);
        this.snack.open(message);
        after?.();
      },
      error: (err: HttpErrorResponse) => {
        this.busy.set(false);
        if (err.status === 422) this.snack.open(errorMessage(err), 'Cerrar');
      },
    });
  }
}
