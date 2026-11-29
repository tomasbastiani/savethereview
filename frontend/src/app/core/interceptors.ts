import { HttpContextToken, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';

/** Set to true on a request whose errors the caller shows itself. */
export const SKIP_ERROR_TOAST = new HttpContextToken<boolean>(() => false);

export const tokenInterceptor: HttpInterceptorFn = (req, next) => {
  const token = inject(AuthService).token;
  if (token && req.url.startsWith('/api/') && !req.url.startsWith('/api/v1/public/')) {
    req = req.clone({ setHeaders: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
  } else if (req.url.startsWith('/api/')) {
    req = req.clone({ setHeaders: { Accept: 'application/json' } });
  }
  return next(req);
};

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const snack = inject(MatSnackBar);

  return next(req).pipe(
    catchError((err: HttpErrorResponse) => {
      const isAuthCall = req.url.includes('/auth/login') || req.url.includes('/auth/register');
      if (err.status === 401 && !isAuthCall && !req.url.includes('/public/')) {
        auth.sessionExpired();
      } else if (!req.context.get(SKIP_ERROR_TOAST) && err.status !== 422) {
        snack.open(errorMessage(err), 'Cerrar', { duration: 5000 });
      }
      return throwError(() => err);
    }),
  );
};

export function errorMessage(err: HttpErrorResponse): string {
  if (err.status === 0) return 'No pudimos conectarnos con el servidor. Revisá tu conexión.';
  if (err.status === 403) return err.error?.message ?? 'No tenés permiso para esta acción.';
  if (err.status === 404) return 'No encontramos lo que buscabas.';
  if (err.status === 429) return 'Demasiados intentos. Esperá un momento y probá de nuevo.';
  if (err.status === 422) return firstValidationError(err) ?? 'Revisá los datos ingresados.';
  return 'Ocurrió un error inesperado. Probá de nuevo en unos minutos.';
}

export function firstValidationError(err: HttpErrorResponse): string | null {
  const errors = err.error?.errors as Record<string, string[]> | undefined;
  if (!errors) return err.error?.message ?? null;
  const first = Object.values(errors)[0];
  return first?.[0] ?? null;
}
