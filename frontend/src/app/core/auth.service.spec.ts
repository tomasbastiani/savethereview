import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { Session } from './models';

const session: Session = {
  token: 'abc|123',
  user: { id: 1, name: 'Tito', email: 'owner@demo.test', role: 'owner', is_active: true, branches: [] },
  company: { id: 1, name: 'Parrilla', slug: 'parrilla', timezone: 'America/Argentina/Buenos_Aires', low_score_threshold: 3, escalation_minutes: 120 },
};

describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('stores the token and exposes the user after login', () => {
    service.login('owner@demo.test', 'password').subscribe();
    const req = http.expectOne('/api/v1/auth/login');
    expect(req.request.method).toBe('POST');
    req.flush(session);

    expect(service.token).toBe('abc|123');
    expect(service.isLoggedIn()).toBeTrue();
    expect(service.isOwner()).toBeTrue();
    expect(service.company()?.name).toBe('Parrilla');
  });

  it('ensureLoaded resolves false without a token and does not call the API', () => {
    let result: boolean | undefined;
    service.ensureLoaded().subscribe((r) => (result = r));
    expect(result).toBeFalse();
    http.expectNone('/api/v1/auth/me');
  });

  it('ensureLoaded loads the profile when there is a token', () => {
    localStorage.setItem('str_token', 'abc|123');
    let result: boolean | undefined;
    service.ensureLoaded().subscribe((r) => (result = r));
    http.expectOne('/api/v1/auth/me').flush({ user: { ...session.user, role: 'manager' }, company: session.company });

    expect(result).toBeTrue();
    expect(service.isOwner()).toBeFalse();
  });

  it('clears an invalid stored token', () => {
    localStorage.setItem('str_token', 'expired');
    let result: boolean | undefined;
    service.ensureLoaded().subscribe((r) => (result = r));
    http.expectOne('/api/v1/auth/me').flush({ message: 'Unauthenticated.' }, { status: 401, statusText: 'Unauthorized' });

    expect(result).toBeFalse();
    expect(service.token).toBeNull();
  });

  it('sessionExpired clears the session and goes to login', () => {
    localStorage.setItem('str_token', 'abc|123');
    service.sessionExpired();
    expect(service.token).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(['/login'], { queryParams: { expired: 1 } });
  });
});
