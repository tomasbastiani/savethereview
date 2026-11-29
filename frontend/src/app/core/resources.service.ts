import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { Branch, Company, FeedbackReason, Paginated, User } from './models';
import { toParams } from './api.service';

@Injectable({ providedIn: 'root' })
export class CompanyService {
  private http = inject(HttpClient);

  get(): Observable<Company> {
    return this.http.get<{ data: Company }>('/api/v1/company').pipe(map((r) => r.data));
  }

  update(data: Partial<Company>): Observable<Company> {
    return this.http.put<{ data: Company }>('/api/v1/company', data).pipe(map((r) => r.data));
  }
}

@Injectable({ providedIn: 'root' })
export class BranchesService {
  private http = inject(HttpClient);
  private base = '/api/v1/branches';

  list(): Observable<Branch[]> {
    return this.http.get<Paginated<Branch>>(this.base, { params: toParams({ per_page: 100 }) }).pipe(map((r) => r.data));
  }

  create(data: Partial<Branch>): Observable<Branch> {
    return this.http.post<{ data: Branch }>(this.base, data).pipe(map((r) => r.data));
  }

  update(id: number, data: Partial<Branch>): Observable<Branch> {
    return this.http.put<{ data: Branch }>(`${this.base}/${id}`, data).pipe(map((r) => r.data));
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }

  regenerateToken(id: number): Observable<Branch> {
    return this.http.post<{ data: Branch }>(`${this.base}/${id}/regenerate-token`, {}).pipe(map((r) => r.data));
  }

  qr(id: number, format: 'png' | 'svg'): Observable<Blob> {
    return this.http.get(`${this.base}/${id}/qr`, { params: toParams({ format }), responseType: 'blob' });
  }
}

@Injectable({ providedIn: 'root' })
export class UsersService {
  private http = inject(HttpClient);
  private base = '/api/v1/users';

  list(): Observable<User[]> {
    return this.http.get<Paginated<User>>(this.base, { params: toParams({ per_page: 100 }) }).pipe(map((r) => r.data));
  }

  create(data: Partial<User> & { password: string; branch_ids: number[] }): Observable<User> {
    return this.http.post<{ data: User }>(this.base, data).pipe(map((r) => r.data));
  }

  update(id: number, data: Partial<User> & { password?: string; branch_ids?: number[] }): Observable<User> {
    return this.http.put<{ data: User }>(`${this.base}/${id}`, data).pipe(map((r) => r.data));
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}

@Injectable({ providedIn: 'root' })
export class FeedbackReasonsService {
  private http = inject(HttpClient);
  private base = '/api/v1/feedback-reasons';

  list(activeOnly = false): Observable<FeedbackReason[]> {
    return this.http
      .get<{ data: FeedbackReason[] }>(this.base, { params: toParams({ active_only: activeOnly ? 1 : null }) })
      .pipe(map((r) => r.data));
  }

  create(data: Partial<FeedbackReason>): Observable<FeedbackReason> {
    return this.http.post<{ data: FeedbackReason }>(this.base, data).pipe(map((r) => r.data));
  }

  update(id: number, data: Partial<FeedbackReason>): Observable<FeedbackReason> {
    return this.http.put<{ data: FeedbackReason }>(`${this.base}/${id}`, data).pipe(map((r) => r.data));
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}
