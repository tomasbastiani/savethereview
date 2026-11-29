import { Component, OnInit, inject, signal } from '@angular/core';
import { forkJoin } from 'rxjs';
import { MatTableModule } from '@angular/material/table';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Branch, User } from '../../core/models';
import { BranchesService, UsersService } from '../../core/resources.service';
import { AuthService } from '../../core/auth.service';
import { UserDialogComponent, UserDialogData } from './user-dialog.component';
import { ConfirmDialogComponent, ConfirmData } from '../../shared/confirm-dialog.component';

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [MatTableModule, MatButtonModule, MatIconModule, MatDialogModule, MatProgressBarModule],
  template: `
    <div class="page-header">
      <h1>Usuarios</h1>
      <button mat-flat-button color="primary" (click)="edit(null)">
        <mat-icon>person_add</mat-icon> Nuevo encargado
      </button>
    </div>

    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    } @else {
      @if (managersCount() === 0) {
        <p class="notice">Todavía no hay encargados. Mientras tanto, los casos nuevos te llegan a vos.</p>
      }
      <div class="table-wrap">
        <table mat-table [dataSource]="users()">
          <ng-container matColumnDef="name">
            <th mat-header-cell *matHeaderCellDef>Nombre</th>
            <td mat-cell *matCellDef="let u">
              <strong>{{ u.name }}</strong>
              <div class="muted small">{{ u.email }}</div>
            </td>
          </ng-container>
          <ng-container matColumnDef="role">
            <th mat-header-cell *matHeaderCellDef>Rol</th>
            <td mat-cell *matCellDef="let u">{{ u.role === 'owner' ? 'Dueño' : 'Encargado' }}</td>
          </ng-container>
          <ng-container matColumnDef="branches">
            <th mat-header-cell *matHeaderCellDef>Sucursales</th>
            <td mat-cell *matCellDef="let u">
              {{ u.role === 'owner' ? 'Todas' : branchNames(u) || 'Ninguna' }}
            </td>
          </ng-container>
          <ng-container matColumnDef="status">
            <th mat-header-cell *matHeaderCellDef>Estado</th>
            <td mat-cell *matCellDef="let u">
              <span class="status-chip" [class]="u.is_active ? 'status-resolved' : 'status-unresolved'">
                {{ u.is_active ? 'Activo' : 'Inactivo' }}
              </span>
            </td>
          </ng-container>
          <ng-container matColumnDef="actions">
            <th mat-header-cell *matHeaderCellDef></th>
            <td mat-cell *matCellDef="let u" class="actions">
              @if (u.role === 'manager' || u.id === auth.user()?.id) {
                <button mat-icon-button (click)="edit(u)" aria-label="Editar"><mat-icon>edit</mat-icon></button>
              }
              @if (u.role === 'manager') {
                <button mat-icon-button (click)="remove(u)" aria-label="Borrar"><mat-icon>delete</mat-icon></button>
              }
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
    .actions { text-align: right; white-space: nowrap; }
  `,
})
export class UsersComponent implements OnInit {
  auth = inject(AuthService);
  private api = inject(UsersService);
  private branchesApi = inject(BranchesService);
  private dialog = inject(MatDialog);
  private snack = inject(MatSnackBar);

  users = signal<User[]>([]);
  branches = signal<Branch[]>([]);
  loading = signal(true);
  managersCount = signal(0);
  columns = ['name', 'role', 'branches', 'status', 'actions'];

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    forkJoin([this.api.list(), this.branchesApi.list()]).subscribe({
      next: ([users, branches]) => {
        this.users.set(users);
        this.branches.set(branches);
        this.managersCount.set(users.filter((u) => u.role === 'manager' && u.is_active).length);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  branchNames(u: User): string {
    return (u.branches ?? []).map((b) => b.name).join(', ');
  }

  edit(user: User | null): void {
    const data: UserDialogData = { user, branches: this.branches() };
    this.dialog
      .open(UserDialogComponent, { data })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.snack.open('Usuario guardado.');
          if (user?.id === this.auth.user()?.id) this.auth.refreshProfile();
          this.load();
        }
      });
  }

  remove(u: User): void {
    const data: ConfirmData = {
      title: 'Borrar encargado',
      message: `¿Borrar a ${u.name}? Sus casos quedan sin asignar. Si solo querés quitarle el acceso, desactivalo.`,
      confirmText: 'Borrar',
      danger: true,
    };
    this.dialog
      .open(ConfirmDialogComponent, { data })
      .afterClosed()
      .subscribe((ok) => {
        if (!ok) return;
        this.api.delete(u.id).subscribe(() => {
          this.snack.open('Usuario borrado.');
          this.load();
        });
      });
  }
}
