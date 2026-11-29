import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Dashboard } from './models';
import { toParams } from './api.service';

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private http = inject(HttpClient);

  get(filters: { from?: string | null; to?: string | null; branch_id?: number | null }): Observable<Dashboard> {
    return this.http.get<Dashboard>('/api/v1/dashboard', { params: toParams(filters) });
  }
}

/** Builds the highlighted sentence of the panel. */
export function headlineText(h: Dashboard['headline']): string {
  const detected = h.detected === 1 ? '1 cliente insatisfecho detectado' : `${h.detected} clientes insatisfechos detectados`;
  const recovered = h.recovered === 1 ? '1 recuperado' : `${h.recovered} recuperados`;
  return `${h.label}: ${detected}, ${recovered}.`;
}
