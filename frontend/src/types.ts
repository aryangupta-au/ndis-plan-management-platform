export type Role = 'participant' | 'provider' | 'plan-manager' | 'admin';

export interface Participant {
  id: string;
  syntheticRef: string;
  fullName: string;
  email: string | null;
  suburb: string | null;
  state: string | null;
  status: 'active' | 'on-hold' | 'exited';
}

export interface BudgetLine {
  categoryCode: string;
  categoryName: string;
  allocatedCents: number;
  spentCents: number;
  remainingCents: number;
  percentUsed: number;
}

export interface BudgetSummary {
  planId: string;
  participantId: string;
  startDate: string;
  endDate: string;
  totalAllocatedCents: number;
  totalSpentCents: number;
  totalRemainingCents: number;
  lines: BudgetLine[];
}

export interface Claim {
  id: string;
  invoiceNumber: string;
  categoryCode: string;
  serviceDate: string;
  amountCents: number;
  gstCents: number;
  status: 'pending-review' | 'approved' | 'rejected' | 'paid';
  rejectionReasons: string[];
}

export interface ForecastLine {
  categoryCode: string;
  dailyBurnCents: number;
  projectedRemainingCents: number;
  daysUntilExhausted: number | null;
  risk: 'on-track' | 'watch' | 'overspend-risk' | 'exhausted';
}

/** Integer AUD cents to a display string; mirrors src/money.js. */
export function formatAud(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100).toLocaleString('en-AU');
  return `${sign}A$${dollars}.${String(abs % 100).padStart(2, '0')}`;
}
