import { Component, OnInit, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { MatTableModule } from '@angular/material/table';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Branch } from '../../core/models';
import { BranchesService } from '../../core/resources.service';
import { AuthService } from '../../core/auth.service';
import { BranchDialogComponent, BranchDialogData } from './branch-dialog.component';
import { ConfirmDialogComponent, ConfirmData } from '../../shared/confirm-dialog.component';
import { errorMessage } from '../../core/interceptors';

@Component({
  selector: 'app-branches',
  standalone: true,
  imports: [MatTableModule, MatButtonModule, MatIconModule, MatMenuModule, MatDialogModule, MatProgressBarModule, MatTooltipModule],
  template: `
    <div class="page-header">
      <h1>Sucursales</h1>
      <button mat-flat-button color="primary" (click)="edit(null)">
        <mat-icon>add</mat-icon> Nueva sucursal
      </button>
    </div>

    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    } @else if (branches().length === 0) {
      <div class="empty-state">
        <mat-icon>storefront</mat-icon>
        <p>Todavía no cargaste sucursales. Creá la primera para generar su QR.</p>
        <button mat-flat-button color="primary" (click)="edit(null)">Crear sucursal</button>
      </div>
    } @else {
      <div class="table-wrap">
        <table mat-table [dataSource]="branches()">
          <ng-container matColumnDef="name">
            <th mat-header-cell *matHeaderCellDef>Sucursal</th>
            <td mat-cell *matCellDef="let b">
              <strong>{{ b.name }}</strong> <span class="muted">· {{ b.code }}</span>
              @if (b.address) {
                <div class="muted small">{{ b.address }}</div>
              }
            </td>
          </ng-container>
          <ng-container matColumnDef="managers">
            <th mat-header-cell *matHeaderCellDef>Encargados</th>
            <td mat-cell *matCellDef="let b">
              {{ managerNames(b) || 'Sin encargado' }}
            </td>
          </ng-container>
          <ng-container matColumnDef="threshold">
            <th mat-header-cell *matHeaderCellDef>Baja si</th>
            <td mat-cell *matCellDef="let b">
              ≤ {{ b.effective_threshold }}
              @if (b.low_score_threshold === null) {
                <span class="muted small">(empresa)</span>
              }
            </td>
          </ng-container>
          <ng-container matColumnDef="google">
            <th mat-header-cell *matHeaderCellDef>Google</th>
            <td mat-cell *matCellDef="let b">
              @if (b.google_review_url) {
                <mat-icon class="ok" matTooltip="Link de Google configurado">check_circle</mat-icon>
              } @else {
                <span class="muted">—</span>
              }
            </td>
          </ng-container>
          <ng-container matColumnDef="status">
            <th mat-header-cell *matHeaderCellDef>Estado</th>
            <td mat-cell *matCellDef="let b">
              <span class="status-chip" [class]="b.is_active ? 'status-resolved' : 'status-unresolved'">
                {{ b.is_active ? 'Activa' : 'Inactiva' }}
              </span>
            </td>
          </ng-container>
          <ng-container matColumnDef="actions">
            <th mat-header-cell *matHeaderCellDef></th>
            <td mat-cell *matCellDef="let b" class="actions">
              <button mat-stroked-button [matMenuTriggerFor]="qrMenu">
                <mat-icon>qr_code_2</mat-icon> QR
              </button>
              <mat-menu #qrMenu="matMenu">
                <button mat-menu-item (click)="download(b, 'png')">Descargar PNG</button>
                <button mat-menu-item (click)="download(b, 'svg')">Descargar SVG</button>
                <a mat-menu-item [href]="b.public_url" target="_blank" rel="noopener">Abrir la pantalla pública</a>
                <button mat-menu-item (click)="regenerate(b)">Regenerar QR…</button>
              </mat-menu>
              <button mat-icon-button [matMenuTriggerFor]="more" aria-label="Más acciones">
                <mat-icon>more_vert</mat-icon>
              </button>
              <mat-menu #more="matMenu">
                <button mat-menu-item (click)="edit(b)"><mat-icon>edit</mat-icon> Editar</button>
                <button mat-menu-item (click)="remove(b)"><mat-icon>delete</mat-icon> Borrar</button>
              </mat-menu>
            </td>
          </ng-container>
          <tr mat-header-row *matHeaderRowDef="columns"></tr>
          <tr mat-row *matRowDef="let row; columns: columns"></tr>
        </table>
      </div>
    }
  `,
  styles: `
    .small { font-size: 12px; }
    .ok { color: #2e7d32; }
    .actions { white-space: nowrap; text-align: right; }
  `,
})
export class BranchesComponent implements OnInit {
  private api = inject(BranchesService);
  private dialog = inject(MatDialog);
  private snack = inject(MatSnackBar);
  private auth = inject(AuthService);

  branches = signal<Branch[]>([]);
  loading = signal(true);
  columns = ['name', 'managers', 'threshold', 'google', 'status', 'actions'];

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api.list().subscribe({
      next: (b) => {
        this.branches.set(b);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  managerNames(b: Branch): string {
    return (b.managers ?? []).map((m) => m.name).join(', ');
  }

  edit(branch: Branch | null): void {
    const data: BranchDialogData = { branch, companyThreshold: this.auth.company()?.low_score_threshold ?? 3 };
    this.dialog
      .open(BranchDialogComponent, { data })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.snack.open('Sucursal guardada.');
          this.load();
        }
      });
  }

  download(b: Branch, format: 'png' | 'svg'): void {
    this.api.qr(b.id, format).subscribe((blob) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `qr-${b.code.toLowerCase()}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  regenerate(b: Branch): void {
    const data: ConfirmData = {
      title: 'Regenerar QR',
      message: `El QR actual de ${b.name} va a dejar de funcionar y vas a tener que imprimir uno nuevo. ¿Continuar?`,
      confirmText: 'Regenerar',
      danger: true,
    };
    this.dialog
      .open(ConfirmDialogComponent, { data })
      .afterClosed()
      .subscribe((ok) => {
        if (!ok) return;
        this.api.regenerateToken(b.id).subscribe(() => {
          this.snack.open('QR regenerado. Descargá e imprimí el nuevo.');
          this.load();
        });
      });
  }

  remove(b: Branch): void {
    const data: ConfirmData = { title: 'Borrar sucursal', message: `¿Borrar ${b.name}?`, confirmText: 'Borrar', danger: true };
    this.dialog
      .open(ConfirmDialogComponent, { data })
      .afterClosed()
      .subscribe((ok) => {
        if (!ok) return;
        this.api.delete(b.id).subscribe({
          next: () => {
            this.snack.open('Sucursal borrada.');
            this.load();
          },
          error: (err: HttpErrorResponse) => {
            if (err.status === 422) this.snack.open(errorMessage(err), 'Cerrar', { duration: 7000 });
          },
        });
      });
  }
}
