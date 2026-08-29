import { useState } from 'react';
import type { LogEntry } from '../protocol/messages';

type Props = {
  log: LogEntry[];
  onSend: (text: string) => void;
};

export function DiagnosticsPanel({ log, onSend }: Props) {
  const [text, setText] = useState('');

  return (
    <div className="diagnostics">
      <h2>Діагностика з'єднання</h2>
      <div className="diagnostics__log">
        {log.length === 0 && <p className="muted">Поки що подій немає.</p>}
        {log.map((entry) => (
          <p key={entry.id}>
            <span className="muted">{new Date(entry.ts).toLocaleTimeString()}</span> {entry.text}
          </p>
        ))}
      </div>
      <form
        className="diagnostics__form"
        onSubmit={(e) => {
          e.preventDefault();
          const trimmed = text.trim();
          if (!trimmed) return;
          onSend(trimmed);
          setText('');
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Тестове повідомлення..." />
        <button type="submit">Надіслати</button>
      </form>
    </div>
  );
}
