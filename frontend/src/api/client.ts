import type { BudgetSummary, Claim, ForecastLine, Participant } from '../types';

/**
 * Typed API client for the demo backend. The token is held in memory by
 * the caller (never localStorage in this demo) and sent as a bearer token.
 */
export class ApiClient {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
  ) {}

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${this.token}`,
        ...(init.headers ?? {}),
      },
    });
    const payload = (await response.json()) as { data?: T; error?: { message: string } };
    if (!response.ok && response.status !== 422) {
      throw new Error(payload.error?.message ?? `Request failed (${response.status})`);
    }
    return payload.data as T;
  }

  listParticipants(): Promise<Participant[]> {
    return this.request('/participants');
  }

  budgetSummary(planId: string): Promise<BudgetSummary> {
    return this.request(`/plans/${planId}/budget`);
  }

  forecast(planId: string, asOfDate: string): Promise<{ lines: ForecastLine[]; overallRisk: string }> {
    return this.request(`/plans/${planId}/forecast?asOfDate=${asOfDate}`);
  }

  /** A 422 response is a stored, rejected claim with reasons — not a crash. */
  submitClaim(input: Record<string, unknown>): Promise<Claim> {
    return this.request('/claims', { method: 'POST', body: JSON.stringify(input) });
  }

  approveClaim(claimId: string): Promise<Claim> {
    return this.request(`/claims/${claimId}/approve`, { method: 'POST', body: '{}' });
  }
}
