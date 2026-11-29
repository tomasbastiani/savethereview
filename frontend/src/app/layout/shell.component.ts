import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { BreakpointObserver } from '@angular/cdk/layout';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { AuthService } from '../core/auth.service';

interface NavItem {
  path: string;
  label: string;
  icon: string;
  ownerOnly?: boolean;
}

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatSidenavModule,
    MatToolbarModule,
    MatListModule,
    MatIconModule,
    MatButtonModule,
    MatMenuModule,
  ],
  template: `
    <mat-sidenav-container class="shell">
      <mat-sidenav
        #drawer
        [mode]="isMobile() ? 'over' : 'side'"
        [opened]="!isMobile()"
        class="sidenav"
      >
        <div class="brand">
          <mat-icon>favorite</mat-icon>
          <span>SaveTheReview</span>
        </div>
        <div class="company">{{ auth.company()?.name }}</div>
        <mat-nav-list>
          @for (item of nav(); track item.path) {
            <a
              mat-list-item
              [routerLink]="item.path"
              routerLinkActive="active"
              (click)="isMobile() && drawer.close()"
            >
              <mat-icon matListItemIcon>{{ item.icon }}</mat-icon>
              <span matListItemTitle>{{ item.label }}</span>
            </a>
          }
        </mat-nav-list>
      </mat-sidenav>

      <mat-sidenav-content>
        <mat-toolbar color="primary" class="toolbar">
          @if (isMobile()) {
            <button mat-icon-button (click)="drawer.toggle()" aria-label="Abrir menú">
              <mat-icon>menu</mat-icon>
            </button>
          }
          <span class="spacer"></span>
          <button mat-button [matMenuTriggerFor]="userMenu">
            <mat-icon>account_circle</mat-icon>
            {{ auth.user()?.name }}
          </button>
          <mat-menu #userMenu="matMenu">
            <div class="menu-role">{{ auth.isOwner() ? 'Dueño' : 'Encargado' }} · {{ auth.user()?.email }}</div>
            <button mat-menu-item (click)="auth.logout()">
              <mat-icon>logout</mat-icon>
              <span>Cerrar sesión</span>
            </button>
          </mat-menu>
        </mat-toolbar>
        <main class="content">
          <router-outlet />
        </main>
      </mat-sidenav-content>
    </mat-sidenav-container>
  `,
  styles: `
    .shell { height: 100vh; }
    .sidenav { width: 240px; }
    .brand { display: flex; align-items: center; gap: 8px; padding: 20px 16px 4px; font-size: 18px; font-weight: 500; color: #3f51b5; }
    .company { padding: 0 16px 12px 48px; color: rgba(0,0,0,.6); font-size: 13px; }
    .active { background: rgba(63, 81, 181, 0.1); }
    .toolbar { position: sticky; top: 0; z-index: 2; }
    .spacer { flex: 1; }
    .content { padding: 24px; max-width: 1200px; margin: 0 auto; box-sizing: border-box; }
    .menu-role { padding: 8px 16px; font-size: 12px; color: rgba(0,0,0,.6); }
    @media (max-width: 600px) { .content { padding: 16px; } }
  `,
})
export class ShellComponent {
  auth = inject(AuthService);

  isMobile = toSignal(
    inject(BreakpointObserver)
      .observe('(max-width: 900px)')
      .pipe(map((r) => r.matches)),
    { initialValue: false },
  );

  private items: NavItem[] = [
    { path: '/dashboard', label: 'Panel', icon: 'insights', ownerOnly: true },
    { path: '/casos', label: 'Casos', icon: 'support_agent' },
    { path: '/calificaciones', label: 'Calificaciones', icon: 'star_rate' },
    { path: '/sucursales', label: 'Sucursales', icon: 'storefront', ownerOnly: true },
    { path: '/usuarios', label: 'Usuarios', icon: 'group', ownerOnly: true },
    { path: '/configuracion', label: 'Configuración', icon: 'settings', ownerOnly: true },
  ];

  nav = computed(() => this.items.filter((i) => !i.ownerOnly || this.auth.isOwner()));
}
