import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { DashboardService, headlineText } from '../../core/dashboard.service';
import { BranchOptionsService } from '../../core/cases.service';
import { BranchRef, Dashboard } from '../../core/models';
import { formatMinutes, isoDate } from '../../core/api.service';
import { RatingsChartComponent } from './ratings-chart.component';

type Preset = '7' | '30' | '90' | 'month' | 'custom';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    DecimalPipe,
    FormsModule,
    RouterLink,
    MatCardModule,
    MatFormFieldModule,
    MatSelectModule,
    MatInputModule,
    MatDatepickerModule,
    MatIconModule,
    MatButtonModule,
    MatProgressBarModule,
    MatTableModule,
    RatingsChartComponent,
  ],
  template: `
    <div class="page-header">
      <h1>Panel</h1>
      <div class="filters">
        <mat-form-field appearance="outline">
          <mat-label>Período</mat-label>
          <mat-select [(ngModel)]="preset" (selectionChange)="applyPreset()">
            <mat-option value="7">Últimos 7 días</mat-option>
            <mat-option value="30">Últimos 30 días</mat-option>
            <mat-option value="90">Últimos 90 días</mat-option>
            <mat-option value="month">Este mes</mat-option>
            <mat-option value="custom">Personalizado</mat-option>
          </mat-select>
        </mat-form-field>
        @if (preset === 'custom') {
          <mat-form-field appearance="outline">
            <mat-label>Desde – hasta</mat-label>
            <mat-date-range-input [rangePicker]="picker">
              <input matStartDate [(ngModel)]="from" placeholder="Desde" />
              <input matEndDate [(ngModel)]="to" placeholder="Hasta" (dateChange)="load()" />
            </mat-date-range-input>
            <mat-datepicker-toggle matIconSuffix [for]="picker" />
            <mat-date-range-picker #picker />
          </mat-form-field>
        }
        @if (branches().length > 1) {
          <mat-form-field appearance="outline">
            <mat-label>Sucursal</mat-label>
            <mat-select [(ngModel)]="branchId" (selectionChange)="load()">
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

    @if (data(); as d) {
      <mat-card class="headline">
        <mat-card-content>
          <mat-icon>volunteer_activism</mat-icon>
          <span>{{ headline() }}</span>
        </mat-card-content>
      </mat-card>

      @if (d.ratings.total === 0) {
        <div class="empty-state">
          <mat-icon>qr_code_2</mat-icon>
          <p>No hay calificaciones en este período. Asegurate de que los QR estén visibles en cada sucursal.</p>
          <a mat-stroked-button routerLink="/sucursales">Ver sucursales y QR</a>
        </div>
      }

      <div class="kpis">
        <mat-card class="kpi">
          <div class="kpi-label">Calificaciones</div>
          <div class="kpi-value">{{ d.ratings.total }}</div>
          <div class="kpi-sub">Promedio {{ d.ratings.average === null ? '—' : (d.ratings.average | number: '1.1-1') + ' ★' }}</div>
        </mat-card>
        <mat-card class="kpi">
          <div class="kpi-label">Calificaciones bajas</div>
          <div class="kpi-value">{{ pct(d.ratings.low_percentage) }}</div>
          <div class="kpi-sub">{{ d.ratings.low }} en el período</div>
        </mat-card>
        <mat-card class="kpi">
          <div class="kpi-label">Casos</div>
          <div class="kpi-value">{{ d.cases.open + d.cases.contacted }}</div>
          <div class="kpi-sub">abiertos · {{ d.cases.resolved }} resueltos · {{ d.cases.unresolved }} no resueltos</div>
        </mat-card>
        <mat-card class="kpi accent">
          <div class="kpi-label">Tasa de recuperación</div>
          <div class="kpi-value">{{ pct(d.cases.recovery_rate) }}</div>
          <div class="kpi-sub">resueltos / casos cerrados</div>
        </mat-card>
        <mat-card class="kpi">
          <div class="kpi-label">Primera respuesta</div>
          <div class="kpi-value">{{ minutes(d.cases.avg_first_response_minutes) }}</div>
          <div class="kpi-sub">tiempo promedio</div>
        </mat-card>
        <mat-card class="kpi" [class.warn]="d.cases.escalated > 0">
          <div class="kpi-label">Casos escalados</div>
          <div class="kpi-value">{{ d.cases.escalated }}</div>
          <div class="kpi-sub">sin respuesta a tiempo</div>
        </mat-card>
      </div>

      <div class="row">
        <mat-card class="chart-card">
          <mat-card-header><mat-card-title>Calificaciones por día</mat-card-title></mat-card-header>
          <mat-card-content>
            <app-ratings-chart [data]="d.ratings_by_day" />
          </mat-card-content>
        </mat-card>

        <mat-card class="reasons-card">
          <mat-card-header><mat-card-title>Motivos en calificaciones bajas</mat-card-title></mat-card-header>
          <mat-card-content>
            @for (r of d.top_reasons; track r.label) {
              <div class="reason">
                <span class="reason-label">{{ r.label }}</span>
                <div class="bar"><div class="fill" [style.width.%]="(r.count / maxReason()) * 100"></div></div>
                <span class="reason-count">{{ r.count }}</span>
              </div>
            } @empty {
              <p class="muted">Sin motivos registrados en el período.</p>
            }
          </mat-card-content>
        </mat-card>
      </div>

      <mat-card>
        <mat-card-header><mat-card-title>Comparación entre sucursales</mat-card-title></mat-card-header>
        <mat-card-content class="table-wrap">
          <table mat-table [dataSource]="d.branches">
            <ng-container matColumnDef="name">
              <th mat-header-cell *matHeaderCellDef>Sucursal</th>
              <td mat-cell *matCellDef="let b">{{ b.name }}</td>
            </ng-container>
            <ng-container matColumnDef="total">
              <th mat-header-cell *matHeaderCellDef>Calificaciones</th>
              <td mat-cell *matCellDef="let b">{{ b.total }}</td>
            </ng-container>
            <ng-container matColumnDef="average">
              <th mat-header-cell *matHeaderCellDef>Promedio</th>
              <td mat-cell *matCellDef="let b">{{ b.average === null ? '—' : (b.average | number: '1.1-1') }}</td>
            </ng-container>
            <ng-container matColumnDef="low">
              <th mat-header-cell *matHeaderCellDef>Bajas</th>
              <td mat-cell *matCellDef="let b">{{ b.low }}</td>
            </ng-container>
            <ng-container matColumnDef="closed">
              <th mat-header-cell *matHeaderCellDef>Resueltos / no resueltos</th>
              <td mat-cell *matCellDef="let b">{{ b.resolved }} / {{ b.unresolved }}</td>
            </ng-container>
            <ng-container matColumnDef="rate">
              <th mat-header-cell *matHeaderCellDef>Recuperación</th>
              <td mat-cell *matCellDef="let b">{{ pct(b.recovery_rate) }}</td>
            </ng-container>
            <tr mat-header-row *matHeaderRowDef="branchColumns"></tr>
            <tr mat-row *matRowDef="let row; columns: branchColumns"></tr>
          </table>
        </mat-card-content>
      </mat-card>
    }
  `,
  styles: `
    .headline { margin-bottom: 16px; background: #e8eaf6; }
    .headline mat-card-content { display: flex; align-items: center; gap: 12px; font-size: 20px; font-weight: 500; color: #283593; padding: 16px; }
    .kpis { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 12px; margin-bottom: 16px; }
    .kpi { padding: 16px; }
    .kpi-label { font-size: 13px; color: rgba(0,0,0,.6); }
    .kpi-value { font-size: 28px; line-height: 1.2; font-weight: 500; margin: 4px 0; white-space: nowrap; }
    .kpi-sub { font-size: 12px; color: rgba(0,0,0,.6); }
    .kpi.accent .kpi-value { color: #2e7d32; }
    .kpi.warn .kpi-value { color: #c62828; }
    .row { display: grid; grid-template-columns: 2fr 1fr; gap: 16px; margin-bottom: 16px; }
    @media (max-width: 900px) { .row { grid-template-columns: 1fr; } }
    .reason { display: grid; grid-template-columns: 130px 1fr 32px; align-items: center; gap: 8px; margin: 10px 0; }
    .reason-label { font-size: 14px; }
    .bar { background: #f1f1f1; border-radius: 4px; height: 10px; }
    .fill { background: #e57373; height: 100%; border-radius: 4px; }
    .reason-count { text-align: right; font-weight: 500; }
  `,
})
export class DashboardComponent implements OnInit {
  private api = inject(DashboardService);
  private branchOptions = inject(BranchOptionsService);

  data = signal<Dashboard | null>(null);
  loading = signal(true);
  branches = signal<BranchRef[]>([]);
  branchColumns = ['name', 'total', 'average', 'low', 'closed', 'rate'];

  preset: Preset = '30';
  from: Date | null = null;
  to: Date | null = null;
  branchId: number | null = null;

  headline = computed(() => {
    const d = this.data();
    return d ? headlineText(d.headline) : '';
  });

  maxReason = computed(() => Math.max(1, ...(this.data()?.top_reasons ?? []).map((r) => r.count)));

  ngOnInit(): void {
    this.branchOptions.options().subscribe((b) => this.branches.set(b));
    this.applyPreset();
  }

  applyPreset(): void {
    const today = new Date();
    if (this.preset === 'custom') {
      return;
    }
    this.to = today;
    if (this.preset === 'month') {
      this.from = new Date(today.getFullYear(), today.getMonth(), 1);
    } else {
      const days = Number(this.preset);
      this.from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1));
    }
    this.load();
  }

  load(): void {
    if (!this.from || !this.to) return;
    this.loading.set(true);
    this.api.get({ from: isoDate(this.from), to: isoDate(this.to), branch_id: this.branchId }).subscribe({
      next: (d) => {
        this.data.set(d);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  pct(value: number | null): string {
    return value === null ? '—' : `${value.toLocaleString('es-AR', { maximumFractionDigits: 1 })}%`;
  }

  minutes(value: number | null): string {
    return formatMinutes(value);
  }
}
