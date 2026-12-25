import type { BudgetSummary, ForecastLine } from '../types';
import { formatAud } from '../types';
import { BudgetChart } from './BudgetChart';

const RISK_LABEL: Record<ForecastLine['risk'], string> = {
  'on-track': 'On track',
  watch: 'Watch',
  'overspend-risk': 'Overspend risk',
  exhausted: 'Budget exhausted',
};

/** Plan-manager dashboard: totals, category budgets and burn-rate risks. */
export function Dashboard({
  summary,
  forecast,
}: {
  summary: BudgetSummary;
  forecast: ForecastLine[];
}) {
  return (
    <main className="dashboard">
      <header>
        <h1>Plan budget dashboard</h1>
        <p>
          Plan {summary.startDate} to {summary.endDate} · synthetic demo data, not for real claims.
        </p>
      </header>
      <section className="stat-grid" aria-label="Plan totals">
        <div className="card stat">
          <span>Allocated</span>
          <strong>{formatAud(summary.totalAllocatedCents)}</strong>
        </div>
        <div className="card stat">
          <span>Spent / committed</span>
          <strong>{formatAud(summary.totalSpentCents)}</strong>
        </div>
        <div className="card stat">
          <span>Remaining</span>
          <strong>{formatAud(summary.totalRemainingCents)}</strong>
        </div>
      </section>
      <BudgetChart lines={summary.lines} />
      <section className="card" aria-label="Budget forecast">
        <h2>Burn-rate forecast</h2>
        <table>
          <thead>
            <tr>
              <th>Category</th>
              <th>Daily burn</th>
              <th>Projected remaining</th>
              <th>Days until exhausted</th>
              <th>Risk</th>
            </tr>
          </thead>
          <tbody>
            {forecast.map((line) => (
              <tr key={line.categoryCode}>
                <td>{line.categoryCode}</td>
                <td>{formatAud(line.dailyBurnCents)}</td>
                <td>{formatAud(line.projectedRemainingCents)}</td>
                <td>{line.daysUntilExhausted ?? '—'}</td>
                <td>{RISK_LABEL[line.risk]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <small>Linear early-warning estimate only — not a guarantee.</small>
      </section>
    </main>
  );
}
