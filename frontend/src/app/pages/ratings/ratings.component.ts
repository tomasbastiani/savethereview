import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { BranchOptionsService, RatingsService } from '../../core/cases.service';
import { BranchRef, Rating } from '../../core/models';
import { isoDate } from '../../core/api.service';
import { StarsComponent } from '../../shared/stars.component';

@Component({
  selector: 'app-ratings',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    MatTableModule,
    MatPaginatorModule,
    MatFormFieldModule,
    MatSelectModule,
    MatInputModule,
    MatDatepickerModule,
    MatIconModule,
    MatButtonModule,
    MatProgressBarModule,
    StarsComponent,
  ],
  template: `
    <div class="page-header"><h1>Calificaciones</h1></div>
    <div class="filters">
      @if (branches().length > 1) {
        <mat-form-field appearance="outline">
          <mat-label>Sucursal</mat-label>
          <mat-select [(ngModel)]="branchId" (selectionChange)="reload()">
            <mat-option [value]="null">Todas</mat-option>
            @for (b of branches(); track b.id) {
              <mat-option [value]="b.id">{{ b.name }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      }
      <mat-form-field appearance="outline">
        <mat-label>Puntaje</mat-label>
        <mat-select [(ngModel)]="score" (selectionChange)="reload()">
          <mat-option [value]="null">Todos</mat-option>
          @for (n of [5, 4, 3, 2, 1]; track n) {
            <mat-option [value]="n">{{ n }} ★</mat-option>
          }
        </mat-select>
      </mat-form-field>
      <mat-form-field appearance="outline">
        <mat-label>Tipo</mat-label>
        <mat-select [(ngModel)]="isLow" (selectionChange)="reload()">
          <mat-option [value]="null">Todas</mat-option>
          <mat-option [value]="true">Solo bajas</mat-option>
          <mat-option [value]="false">Solo buenas</mat-option>
        </mat-select>
      </mat-form-field>
      <mat-form-field appearance="outline">
        <mat-label>Período</mat-label>
        <mat-date-range-input [rangePicker]="picker">
          <input matStartDate placeholder="Desde" [(ngModel)]="from" (dateChange)="reload()" />
          <input matEndDate placeholder="Hasta" [(ngModel)]="to" (dateChange)="reload()" />
        </mat-date-range-input>
        <mat-hint>dd/mm/aaaa</mat-hint>
        <mat-datepicker-toggle matIconSuffix [for]="picker" />
        <mat-date-range-picker #picker />
      </mat-form-field>
      @if (hasFilters()) {
        <button mat-button (click)="clear()">Limpiar filtros</button>
      }
    </div>

    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    }
    @if (!loading() && ratings().length === 0) {
      <div class="empty-state">
        <mat-icon>star_outline</mat-icon>
        <p>{{ hasFilters() ? 'No hay calificaciones con estos filtros.' : 'Todavía no hay calificaciones. Imprimí el QR de tus sucursales para empezar.' }}</p>
      </div>
    } @else if (ratings().length > 0) {
      <div class="table-wrap">
        <table mat-table [dataSource]="ratings()">
          <ng-container matColumnDef="date">
            <th mat-header-cell *matHeaderCellDef>Fecha</th>
            <td mat-cell *matCellDef="let r" class="nowrap">{{ r.created_at | date: 'dd/MM/yyyy HH:mm' }}</td>
          </ng-container>
          <ng-container matColumnDef="branch">
            <th mat-header-cell *matHeaderCellDef>Sucursal</th>
            <td mat-cell *matCellDef="let r">{{ r.branch.name }}</td>
          </ng-container>
          <ng-container matColumnDef="score">
            <th mat-header-cell *matHeaderCellDef>Puntaje</th>
            <td mat-cell *matCellDef="let r"><app-stars [score]="r.score" /></td>
          </ng-container>
          <ng-container matColumnDef="reason">
            <th mat-header-cell *matHeaderCellDef>Motivo</th>
            <td mat-cell *matCellDef="let r">{{ r.reason?.label ?? '—' }}</td>
          </ng-container>
          <ng-container matColumnDef="comment">
            <th mat-header-cell *matHeaderCellDef>Comentario</th>
            <td mat-cell *matCellDef="let r" class="comment">{{ r.comment || '—' }}</td>
          </ng-container>
          <ng-container matColumnDef="contact">
            <th mat-header-cell *matHeaderCellDef>Contacto</th>
            <td mat-cell *matCellDef="let r">{{ r.contact_name || r.contact_email || r.contact_phone || '—' }}</td>
          </ng-container>
          <ng-container matColumnDef="case">
            <th mat-header-cell *matHeaderCellDef>Caso</th>
            <td mat-cell *matCellDef="let r">
              @if (r.case_id) {
                <a [routerLink]="['/casos', r.case_id]">#{{ r.case_id }}</a>
              } @else {
                <span class="muted">—</span>
              }
            </td>
          </ng-container>
          <tr mat-header-row *matHeaderRowDef="columns"></tr>
          <tr mat-row *matRowDef="let row; columns: columns" [class.low]="row.is_low"></tr>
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
    .nowrap { white-space: nowrap; }
    .comment { max-width: 340px; }
    tr.low { background: #fff8f8; }
    .filters { margin-bottom: 8px; }
  `,
})
export class RatingsComponent implements OnInit {
  private api = inject(RatingsService);
  private branchOptions = inject(BranchOptionsService);

  columns = ['date', 'branch', 'score', 'reason', 'comment', 'contact', 'case'];
  ratings = signal<Rating[]>([]);
  branches = signal<BranchRef[]>([]);
  total = signal(0);
  loading = signal(true);

  branchId: number | null = null;
  score: number | null = null;
  isLow: boolean | null = null;
  from: Date | null = null;
  to: Date | null = null;
  page = 1;
  perPage = 20;

  ngOnInit(): void {
    this.branchOptions.options().subscribe((b) => this.branches.set(b));
    this.load();
  }

  hasFilters(): boolean {
    return this.branchId !== null || this.score !== null || this.isLow !== null || !!this.from || !!this.to;
  }

  clear(): void {
    this.branchId = this.score = this.isLow = null;
    this.from = this.to = null;
    this.reload();
  }

  reload(): void {
    // Wait for a complete range before filtering by end date.
    if (this.from && !this.to) return this.loadFirstPage(false);
    this.loadFirstPage(true);
  }

  onPage(e: PageEvent): void {
    this.page = e.pageIndex + 1;
    this.perPage = e.pageSize;
    this.load();
  }

  private loadFirstPage(useTo: boolean): void {
    this.page = 1;
    this.load(useTo);
  }

  private load(useTo = true): void {
    this.loading.set(true);
    this.api
      .list({
        branch_id: this.branchId,
        score: this.score,
        is_low: this.isLow,
        from: this.from ? isoDate(this.from) : null,
        to: useTo && this.to ? isoDate(this.to) : null,
        page: this.page,
        per_page: this.perPage,
      })
      .subscribe({
        next: (res) => {
          this.ratings.set(res.data);
          this.total.set(res.meta.total);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }
}
