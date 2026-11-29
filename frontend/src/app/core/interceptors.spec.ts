import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AuthService } from './auth.service';
import { errorInterceptor, tokenInterceptor } from './interceptors';

describe('HTTP interceptors', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let auth: jasmine.SpyObj<AuthService>;
  let snack: jasmine.SpyObj<MatSnackBar>;
  let token: string | null;

  beforeEach(() => {
    token = 'secret-token';
    auth = jasmine.createSpyObj<AuthService>('AuthService', ['sessionExpired'], {});
    Object.defineProperty(auth, 'token', { get: () => token });
    snack = jasmine.createSpyObj<MatSnackBar>('MatSnackBar', ['open']);

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([tokenInterceptor, errorInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: auth },
        { provide: MatSnackBar, useValue: snack },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('adds the bearer token to private API calls', () => {
    http.get('/api/v1/cases').subscribe();
    const req = backend.expectOne('/api/v1/cases');
    expect(req.request.headers.get('Authorization')).toBe('Bearer secret-token');
    req.flush({});
  });

  it('never sends the token to public endpoints', () => {
    http.get('/api/v1/public/branches/abc').subscribe();
    const req = backend.expectOne('/api/v1/public/branches/abc');
    expect(req.request.headers.has('Authorization')).toBeFalse();
    req.flush({});
  });

  it('expires the session on 401', () => {
    http.get('/api/v1/cases').subscribe({ error: () => undefined });
    backend.expectOne('/api/v1/cases').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(auth.sessionExpired).toHaveBeenCalled();
  });

  it('shows a message on server errors but not on validation errors', () => {
    http.get('/api/v1/cases').subscribe({ error: () => undefined });
    backend.expectOne('/api/v1/cases').flush({}, { status: 500, statusText: 'Server Error' });
    expect(snack.open).toHaveBeenCalledTimes(1);

    http.post('/api/v1/branches', {}).subscribe({ error: () => undefined });
    backend.expectOne('/api/v1/branches').flush({ errors: { name: ['x'] } }, { status: 422, statusText: 'Unprocessable' });
    expect(snack.open).toHaveBeenCalledTimes(1);
  });
});
