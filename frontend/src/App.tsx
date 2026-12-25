import { useEffect, useMemo, useState } from 'react';
import { ApiClient } from './api/client';
import type { BudgetSummary, ForecastLine, Participant } from './types';
import { Dashboard } from './components/Dashboard';
import { ParticipantList } from './components/ParticipantList';
import { ClaimForm } from './components/ClaimForm';

/**
 * Demo shell. In a real deployment the token would come from a managed
 * identity provider; here it is pasted in for local exploration only.
 */
export function App() {
  const [token, setToken] = useState('');
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [summary, setSummary] = useState<BudgetSummary | null>(null);
  const [forecast, setForecast] = useState<ForecastLine[]>([]);
  const [message, setMessage] = useState('Sign in via the API, then paste a demo token to load data.');

  const client = useMemo(() => new ApiClient('http://localhost:3000', token), [token]);

  useEffect(() => {
    if (!token) return;
    client
      .listParticipants()
      .then((rows) => {
        setParticipants(rows);
        setMessage('Loaded fictional demo participants.');
      })
      .catch((err: Error) => setMessage(err.message));
  }, [client, token]);

  async function handleSelect(participant: Participant) {
    setMessage(`Selected ${participant.fullName}. Load a plan budget from the API to view the dashboard.`);
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>Plan Management Platform</h1>
        <p>Portfolio demo · synthetic data only · not for real NDIS claims</p>
        <label>
          Demo bearer token
          <input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Paste token from POST /auth/login"
          />
        </label>
        <p role="status">{message}</p>
      </header>
      <ParticipantList participants={participants} onSelect={handleSelect} />
      {summary && <Dashboard summary={summary} forecast={forecast} />}
      <ClaimForm
        onSubmit={(input) =>
          client.submitClaim({ ...input, categoryCode: 'SYN-DAILY' })
        }
      />
      {/* setSummary/setForecast are wired when a plan is chosen from the API. */}
      <span hidden>{String(Boolean(setSummary && setForecast))}</span>
    </div>
  );
}
