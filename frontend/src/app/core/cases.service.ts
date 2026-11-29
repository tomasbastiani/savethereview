import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { SKIP_ERROR_TOAST } from './interceptors';
import { Observable, map, of } from 'rxjs';
import { BranchRef, CaseStatus, Paginated, Rating, RecoveryCase } from './models';
import { toParams } from './api.service';
import { AuthService } from './auth.service';
import { BranchesService } from './resources.service';

export interface CaseDetail {
  data: RecoveryCase;
  meta: {
    assignable_users: (BranchRef & { role: string })[];
    can_reopen: boolean;
    transitions: CaseStatus[];
  };
}

export interface CaseFilters {
  status?: CaseStatus | '';
  branch_id?: number | null;
  assigned_user_id?: number | null;
  from?: string | null;
  to?: string | null;
  page?: number;
  per_page?: number;
}

export interface RatingFilters {
  branch_id?: number | null;
  score?: number | null;
  is_low?: boolean | null;
  from?: string | null;
  to?: string | null;
  page?: number;
  per_page?: number;
}

@Injectable({ providedIn: 'root' })
export class CasesService {
  private http = inject(HttpClient);
  private base = '/api/v1/cases';

  list(filters: CaseFilters): Observable<Paginated<RecoveryCase>> {
    return this.http.get<Paginated<RecoveryCase>>(this.base, { params: toParams({ ...filters }) });
  }

  get(id: number): Observable<CaseDetail> {
    // The detail page shows its own "not found" state.
    return this.http.get<CaseDetail>(`${this.base}/${id}`, { context: new HttpContext().set(SKIP_ERROR_TOAST, true) });
  }

  addNote(id: number, body: string): Observable<CaseDetail> {
    return this.http.post<CaseDetail>(`${this.base}/${id}/notes`, { body });
  }

  changeStatus(id: number, status: CaseStatus, resolution_summary?: string | null): Observable<CaseDetail> {
    return this.http.patch<CaseDetail>(`${this.base}/${id}/status`, { status, resolution_summary });
  }

  assign(id: number, userId: number): Observable<CaseDetail> {
    return this.http.patch<CaseDetail>(`${this.base}/${id}/assign`, { user_id: userId });
  }
}

@Injectable({ providedIn: 'root' })
export class RatingsService {
  private http = inject(HttpClient);

  list(filters: RatingFilters): Observable<Paginated<Rating>> {
    const params = toParams({ ...filters, is_low: filters.is_low === null || filters.is_low === undefined ? null : filters.is_low ? 1 : 0 });
    return this.http.get<Paginated<Rating>>('/api/v1/ratings', { params });
  }
}

/** Branches the current user can filter by: all for owners, assigned ones for managers. */
@Injectable({ providedIn: 'root' })
export class BranchOptionsService {
  private auth = inject(AuthService);
  private branches = inject(BranchesService);

  options(): Observable<BranchRef[]> {
    if (this.auth.isOwner()) {
      return this.branches.list().pipe(map((list) => list.map((b) => ({ id: b.id, name: b.name }))));
    }
    return of(this.auth.user()?.branches ?? []);
  }
}
