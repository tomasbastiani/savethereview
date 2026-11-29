import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { CasesService, BranchOptionsService, CaseFilters } from '../../core/cases.service';
import { BranchRef, CaseStatus, RecoveryCase, STATUS_LABELS } from '../../core/models';
import { StarsComponent } from '../../shared/stars.component';
import { TimeAgoPipe } from '../../shared/time-ago.pipe';

@Component({
  selector: 'app-cases-list',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    MatTableModule,
    MatPaginatorModule,
    MatFormFieldModule,
    MatSelectModule,
    MatIconModule,
    MatButtonModule,
    MatProgressBarModule,
    MatTooltipModule,
    StarsComponent,
    TimeAgoPipe,
  ],
  template: `
    <div class="page-header">
      <h1>Casos de recuperación</h1>
      <div class="filters">
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Estado</mat-label>
          <mat-select [(ngModel)]="status" (selectionChange)="reload()">
            <mat-option value="">Todos</mat-option>
            @for (s of statuses; track s) {
              <mat-option [value]="s">{{ labels[s] }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        @if (branches().length > 1) {
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>Sucursal</mat-label>
            <mat-select [(ngModel)]="branchId" (selectionChange)="reload()">
              <mat-option [value]="null">Todas</mat-option>
              @for (b of branches(); track b.id) {
                <mat-option [value]="b.id">{{ b.name }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        }
      </div>
    </div>

    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    }
    @if (!loading() && cases().length === 0) {
      <div class="empty-state">
        <mat-icon>sentiment_satisfied</mat-icon>
        <p>{{ status || branchId ? 'No hay casos con estos filtros.' : 'No hay casos todavía. Cuando un cliente califique bajo, va a aparecer acá.' }}</p>
      </div>
    } @else if (cases().length > 0) {
      <div class="table-wrap">
        <table mat-table [dataSource]="cases()">
          <ng-container matColumnDef="status">
            <th mat-header-cell *matHeaderCellDef>Estado</th>
            <td mat-cell *matCellDef="let c">
              <span class="status-chip status-{{ c.status }}">{{ labels[c.status] }}</span>
              @if (c.escalated_at) {
                <span class="badge-escalated" matTooltip="Pasó el tiempo de respuesta y se avisó a los dueños">
                  <mat-icon inline>priority_high</mat-icon>Escalado
                </span>
              }
            </td>
          </ng-container>
          <ng-container matColumnDef="rating">
            <th mat-header-cell *matHeaderCellDef>Calificación</th>
            <td mat-cell *matCellDef="let c">
              <app-stars [score]="c.rating.score" />
              @if (c.rating.reason) {
                <div class="muted small">{{ c.rating.reason.label }}</div>
              }
            </td>
          </ng-container>
          <ng-container matColumnDef="comment">
            <th mat-header-cell *matHeaderCellDef>Comentario</th>
            <td mat-cell *matCellDef="let c" class="comment">{{ c.rating.comment || '—' }}</td>
          </ng-container>
          <ng-container matColumnDef="branch">
            <th mat-header-cell *matHeaderCellDef>Sucursal</th>
            <td mat-cell *matCellDef="let c">{{ c.branch.name }}</td>
          </ng-container>
          <ng-container matColumnDef="assigned">
            <th mat-header-cell *matHeaderCellDef>Asignado</th>
            <td mat-cell *matCellDef="let c">{{ c.assigned_user?.name ?? 'Sin asignar' }}</td>
          </ng-container>
          <ng-container matColumnDef="age">
            <th mat-header-cell *matHeaderCellDef>Antigüedad</th>
            <td mat-cell *matCellDef="let c" class="nowrap">{{ c.created_at | timeAgo }}</td>
          </ng-container>
          <tr mat-header-row *matHeaderRowDef="columns"></tr>
          <tr mat-row *matRowDef="let row; columns: columns" class="clickable" (click)="open(row)"></tr>
        </table>
      </div>
      <mat-paginator
        [length]="total()"
        [pageSize]="perPage"
        [pageIndex]="page - 1"
        [pageSizeOptions]="[10, 20, 50, 100]"
        (page)="onPage($event)"
      />
    }
  `,
  styles: `
    .small { font-size: 12px; }
    .nowrap { white-space: nowrap; }
    .comment { max-width: 320px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .badge-escalated { margin-left: 6px; }
    .badge-escalated mat-icon { font-size: 14px; }
  `,
})
export class CasesListComponent implements OnInit {
  private api = inject(CasesService);
  private branchOptions = inject(BranchOptionsService);
  private router = inject(Router);

  labels: Record<string, string> = STATUS_LABELS;
  statuses: CaseStatus[] = ['open', 'contacted', 'resolved', 'unresolved'];
  columns = ['status', 'rating', 'comment', 'branch', 'assigned', 'age'];

  cases = signal<RecoveryCase[]>([]);
  branches = signal<BranchRef[]>([]);
  total = signal(0);
  loading = signal(true);

  status: CaseStatus | '' = '';
  branchId: number | null = null;
  page = 1;
  perPage = 20;

  ngOnInit(): void {
    this.branchOptions.options().subscribe((b) => this.branches.set(b));
    this.load();
  }

  reload(): void {
    this.page = 1;
    this.load();
  }

  onPage(e: PageEvent): void {
    this.page = e.pageIndex + 1;
    this.perPage = e.pageSize;
    this.load();
  }

  open(c: RecoveryCase): void {
    this.router.navigate(['/casos', c.id]);
  }

  private load(): void {
    this.loading.set(true);
    const filters: CaseFilters = { status: this.status, branch_id: this.branchId, page: this.page, per_page: this.perPage };
    this.api.list(filters).subscribe({
      next: (res) => {
        this.cases.set(res.data);
        this.total.set(res.meta.total);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
