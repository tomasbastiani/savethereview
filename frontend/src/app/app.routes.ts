import { Routes } from '@angular/router';
import { authGuard, guestGuard, homeRedirectGuard, ownerGuard } from './core/guards';

export const routes: Routes = [
  {
    path: 'r/:token',
    title: 'Contanos tu experiencia',
    loadComponent: () => import('./public/rate.component').then((m) => m.RateComponent),
  },
  {
    path: 'login',
    title: 'Ingresar · SaveTheReview',
    canActivate: [guestGuard],
    loadComponent: () => import('./auth/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'registro',
    title: 'Crear cuenta · SaveTheReview',
    canActivate: [guestGuard],
    loadComponent: () => import('./auth/register.component').then((m) => m.RegisterComponent),
  },
  {
    path: '',
    loadComponent: () => import('./layout/shell.component').then((m) => m.ShellComponent),
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', canActivate: [homeRedirectGuard], children: [] },
      {
        path: 'dashboard',
        title: 'Panel · SaveTheReview',
        canActivate: [ownerGuard],
        loadComponent: () => import('./pages/dashboard/dashboard.component').then((m) => m.DashboardComponent),
      },
      {
        path: 'casos',
        title: 'Casos · SaveTheReview',
        loadComponent: () => import('./pages/cases/cases-list.component').then((m) => m.CasesListComponent),
      },
      {
        path: 'casos/:id',
        title: 'Caso · SaveTheReview',
        loadComponent: () => import('./pages/cases/case-detail.component').then((m) => m.CaseDetailComponent),
      },
      {
        path: 'calificaciones',
        title: 'Calificaciones · SaveTheReview',
        loadComponent: () => import('./pages/ratings/ratings.component').then((m) => m.RatingsComponent),
      },
      {
        path: 'sucursales',
        title: 'Sucursales · SaveTheReview',
        canActivate: [ownerGuard],
        loadComponent: () => import('./pages/branches/branches.component').then((m) => m.BranchesComponent),
      },
      {
        path: 'usuarios',
        title: 'Usuarios · SaveTheReview',
        canActivate: [ownerGuard],
        loadComponent: () => import('./pages/users/users.component').then((m) => m.UsersComponent),
      },
      {
        path: 'configuracion',
        title: 'Configuración · SaveTheReview',
        canActivate: [ownerGuard],
        loadComponent: () => import('./pages/settings/settings.component').then((m) => m.SettingsComponent),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
