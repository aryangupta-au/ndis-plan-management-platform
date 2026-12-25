import type { BudgetLine } from '../types';
import { formatAud } from '../types';

/** Accessible budget bars: width shows spend, text carries the numbers. */
export function BudgetChart({ lines }: { lines: BudgetLine[] }) {
  return (
    <section aria-label="Budget by category" className="card">
      <h2>Budget by category</h2>
      {lines.map((line) => (
        <div key={line.categoryCode} className="budget-row">
          <div className="budget-row-head">
            <span>{line.categoryName}</span>
            <span>
              {formatAud(line.remainingCents)} remaining of {formatAud(line.allocatedCents)}
            </span>
          </div>
          <div
            className="budget-track"
            role="progressbar"
            aria-valuenow={Math.min(100, line.percentUsed)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${line.categoryName}: ${line.percentUsed}% used`}
          >
            <div
              className={line.percentUsed > 90 ? 'budget-fill budget-fill-danger' : 'budget-fill'}
              style={{ width: `${Math.min(100, line.percentUsed)}%` }}
            />
          </div>
          <small>{line.percentUsed}% used</small>
        </div>
      ))}
    </section>
  );
}
