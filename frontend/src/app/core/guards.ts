import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from './auth.service';

export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.ensureLoaded().pipe(map((ok) => (ok ? true : router.createUrlTree(['/login']))));
};

export const ownerGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth
    .ensureLoaded()
    .pipe(map((ok) => (!ok ? router.createUrlTree(['/login']) : auth.isOwner() ? true : router.createUrlTree(['/casos']))));
};

export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.ensureLoaded().pipe(map((ok) => (ok ? router.createUrlTree([homeFor(auth)]) : true)));
};

/** Landing page after login: dashboard for owners, cases for managers. */
export const homeRedirectGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.ensureLoaded().pipe(map((ok) => router.createUrlTree([ok ? homeFor(auth) : '/login'])));
};

export function homeFor(auth: AuthService): string {
  return auth.isOwner() ? '/dashboard' : '/casos';
}
