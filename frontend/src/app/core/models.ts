export type Role = 'owner' | 'manager';
export type CaseStatus = 'open' | 'contacted' | 'resolved' | 'unresolved';

export interface BranchRef {
  id: number;
  name: string;
}

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  is_active: boolean;
  branches?: BranchRef[];
  created_at?: string;
}

export interface Company {
  id: number;
  name: string;
  slug: string;
  timezone: string;
  low_score_threshold: number;
  escalation_minutes: number;
}

export interface Session {
  token?: string;
  user: User;
  company: Company;
}

export interface Branch {
  id: number;
  name: string;
  code: string;
  address: string | null;
  public_token: string;
  public_url: string;
  google_review_url: string | null;
  low_score_threshold: number | null;
  effective_threshold: number;
  is_active: boolean;
  managers?: BranchRef[];
  ratings_count?: number;
}

export interface FeedbackReason {
  id: number;
  label: string;
  sort_order: number;
  is_active: boolean;
}

export interface Rating {
  id: number;
  branch: BranchRef;
  score: number;
  comment: string | null;
  reason: { id: number; label: string } | null;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  contact_consent: boolean;
  channel: string;
  is_low: boolean;
  case_id: number | null;
  created_at: string;
}

export interface CaseNote {
  id: number;
  body: string;
  user: BranchRef | null;
  created_at: string;
}

export interface CaseHistoryEntry {
  id: number;
  from_status: CaseStatus | null;
  to_status: CaseStatus;
  user: BranchRef | null;
  created_at: string;
}

export interface RecoveryCase {
  id: number;
  status: CaseStatus;
  branch: BranchRef;
  assigned_user: BranchRef | null;
  rating: Rating;
  first_response_at: string | null;
  resolved_at: string | null;
  escalated_at: string | null;
  resolution_summary: string | null;
  created_at: string;
  notes?: CaseNote[];
  history?: CaseHistoryEntry[];
  assignable_users?: BranchRef[];
  can_reopen?: boolean;
}

export interface Paginated<T> {
  data: T[];
  meta: { current_page: number; last_page: number; per_page: number; total: number };
}

export interface PublicBranch {
  company: { name: string; logo_url: string | null };
  branch: { name: string };
  reasons: { id: number; label: string }[];
}

export interface PublicRatingResponse {
  message: string;
  google_review_url: string | null;
}

export interface Dashboard {
  period: { from: string; to: string };
  headline: { label: string; detected: number; recovered: number };
  ratings: { total: number; average: number | null; low: number; low_percentage: number | null };
  cases: {
    open: number;
    contacted: number;
    resolved: number;
    unresolved: number;
    escalated: number;
    recovery_rate: number | null;
    avg_first_response_minutes: number | null;
  };
  top_reasons: { label: string; count: number }[];
  ratings_by_day: { date: string; count: number; average: number | null; low: number }[];
  branches: {
    id: number;
    name: string;
    total: number;
    average: number | null;
    low: number;
    resolved: number;
    unresolved: number;
    recovery_rate: number | null;
  }[];
}

export const STATUS_LABELS: Record<CaseStatus, string> = {
  open: 'Abierto',
  contacted: 'Contactado',
  resolved: 'Resuelto',
  unresolved: 'No resuelto',
};
