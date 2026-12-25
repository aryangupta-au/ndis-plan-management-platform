import type { Participant } from '../types';

export function ParticipantList({
  participants,
  onSelect,
}: {
  participants: Participant[];
  onSelect: (participant: Participant) => void;
}) {
  if (participants.length === 0) {
    return <p className="card">No participants yet. Add a fictional participant to explore the demo.</p>;
  }
  return (
    <section aria-label="Participants" className="card">
      <h2>Participants (fictional demo data)</h2>
      <ul className="participant-list">
        {participants.map((participant) => (
          <li key={participant.id}>
            <button type="button" onClick={() => onSelect(participant)}>
              <strong>{participant.fullName}</strong>
              <span>
                {participant.syntheticRef} · {participant.suburb ?? '—'} {participant.state ?? ''} ·{' '}
                {participant.status}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
