import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Observable } from 'rxjs';
import { PublicBranch, PublicRatingResponse } from './models';
import { SKIP_ERROR_TOAST } from './interceptors';

export interface PublicRatingPayload {
  score: number;
  comment?: string | null;
  feedback_reason_id?: number | null;
  contact_name?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  contact_consent?: boolean;
  website?: string;
}

@Injectable({ providedIn: 'root' })
export class PublicService {
  private http = inject(HttpClient);
  private context = new HttpContext().set(SKIP_ERROR_TOAST, true);

  branch(token: string): Observable<PublicBranch> {
    return this.http.get<PublicBranch>(`/api/v1/public/branches/${encodeURIComponent(token)}`, { context: this.context });
  }

  rate(token: string, payload: PublicRatingPayload): Observable<PublicRatingResponse> {
    return this.http.post<PublicRatingResponse>(`/api/v1/public/branches/${encodeURIComponent(token)}/ratings`, payload, {
      context: this.context,
    });
  }
}
