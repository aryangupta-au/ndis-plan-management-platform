import { useState } from 'react';
import type { Claim } from '../types';
import { formatAud } from '../types';

/**
 * Invoice submission form. Amounts are entered in dollars for humans and
 * converted to integer cents before submission, matching the API contract.
 */
export function ClaimForm({
  onSubmit,
}: {
  onSubmit: (input: Record<string, unknown>) => Promise<Claim>;
}) {
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [serviceDate, setServiceDate] = useState('');
  const [units, setUnits] = useState('1');
  const [rateDollars, setRateDollars] = useState('65.00');
  const [result, setResult] = useState<Claim | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const rateCentsPerUnit = Math.round(Number(rateDollars) * 100);
    const unitCount = Number(units);
    try {
      const claim = await onSubmit({
        invoiceNumber,
        serviceDate,
        units: unitCount,
        rateCentsPerUnit,
        amountCents: Math.round(unitCount * rateCentsPerUnit),
      });
      setResult(claim);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed');
    }
  }

  return (
    <section aria-label="Submit invoice" className="card">
      <h2>Submit an invoice (synthetic demo)</h2>
      <form onSubmit={handleSubmit}>
        <label>
          Invoice number
          <input value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} required />
        </label>
        <label>
          Service date
          <input type="date" value={serviceDate} onChange={(e) => setServiceDate(e.target.value)} required />
        </label>
        <label>
          Units
          <input type="number" min="0.25" step="0.25" value={units} onChange={(e) => setUnits(e.target.value)} required />
        </label>
        <label>
          Rate per unit (A$)
          <input type="number" min="0.01" step="0.01" value={rateDollars} onChange={(e) => setRateDollars(e.target.value)} required />
        </label>
        <button type="submit">Validate and submit</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {result && (
        <div role="status">
          <p>
            Claim {result.id}: <strong>{result.status}</strong> · {formatAud(result.amountCents)}
          </p>
          {result.rejectionReasons.length > 0 && (
            <ul>
              {result.rejectionReasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
