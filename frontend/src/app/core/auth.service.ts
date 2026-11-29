import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, of, tap, catchError, map } from 'rxjs';
import { Company, Session, User } from './models';

const TOKEN_KEY = 'str_token';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);

  private readonly _user = signal<User | null>(null);
  private readonly _company = signal<Company | null>(null);
  private loaded = false;

  readonly user = this._user.asReadonly();
  readonly company = this._company.asReadonly();
  readonly isLoggedIn = computed(() => this._user() !== null);
  readonly isOwner = computed(() => this._user()?.role === 'owner');

  get token(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  }

  login(email: string, password: string): Observable<Session> {
    return this.http
      .post<Session>('/api/v1/auth/login', { email, password })
      .pipe(tap((s) => this.setSession(s)));
  }

  register(data: { company_name: string; name: string; email: string; password: string }): Observable<Session> {
    return this.http.post<Session>('/api/v1/auth/register', data).pipe(tap((s) => this.setSession(s)));
  }

  /** Loads the profile once if there is a stored token. Resolves to whether the user is logged in. */
  ensureLoaded(): Observable<boolean> {
    if (this.loaded || !this.token) {
      return of(this.isLoggedIn());
    }
    return this.http.get<Session>('/api/v1/auth/me').pipe(
      tap((s) => this.applyProfile(s)),
      map(() => true),
      catchError(() => {
        this.clear();
        return of(false);
      }),
    );
  }

  refreshProfile(): void {
    this.http.get<Session>('/api/v1/auth/me').subscribe((s) => this.applyProfile(s));
  }

  setCompany(company: Company): void {
    this._company.set(company);
  }

  logout(): void {
    if (this.token) {
      this.http.post('/api/v1/auth/logout', {}).subscribe({ error: () => undefined });
    }
    this.clear();
    this.router.navigate(['/login']);
  }

  /** Called by the interceptor on 401: drop the session and go to login. */
  sessionExpired(): void {
    this.clear();
    this.router.navigate(['/login'], { queryParams: { expired: 1 } });
  }

  private setSession(s: Session): void {
    if (s.token) {
      try {
        localStorage.setItem(TOKEN_KEY, s.token);
      } catch {
        /* storage unavailable */
      }
    }
    this.applyProfile(s);
  }

  private applyProfile(s: Session): void {
    this._user.set(s.user);
    this._company.set(s.company);
    this.loaded = true;
  }

  private clear(): void {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* storage unavailable */
    }
    this._user.set(null);
    this._company.set(null);
    this.loaded = false;
  }
}
