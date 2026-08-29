import { useCallback, useState } from 'react';
import { useGuestConnection } from '../guest/useGuestConnection';
import { QRDisplay } from '../components/QRDisplay';
import { QRScanner } from '../components/QRScanner';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { PlayerList } from '../components/PlayerList';
import { DiagnosticsPanel } from '../components/DiagnosticsPanel';

type Step = { kind: 'scan-offer' } | { kind: 'show-answer'; payload: string };

export function Join({ name }: { name: string }) {
  const { status, rttMs, selfId, players, gameStarted, log, applyHostOffer, sendReadyToggle, sendChatTest } =
    useGuestConnection(name);
  const [step, setStep] = useState<Step>({ kind: 'scan-offer' });
  const [error, setError] = useState<string | null>(null);
  const [scanKey, setScanKey] = useState(0);

  const handleScanOffer = useCallback(
    async (value: string) => {
      setError(null);
      try {
        const answerPayload = await applyHostOffer(value);
        setStep({ kind: 'show-answer', payload: answerPayload });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Не вдалося обробити код запрошення.');
        setScanKey((k) => k + 1);
      }
    },
    [applyHostOffer],
  );

  const self = players.find((p) => p.id === selfId) ?? null;

  return (
    <div className="screen screen--join">
      <h1>Приєднання до гри</h1>

      {error && <p className="error-text">{error}</p>}

      {status !== 'connected' && step.kind === 'scan-offer' && (
        <div className="add-flow">
          <p>Наведіть камеру на QR хоста</p>
          <QRScanner key={scanKey} active onResult={handleScanOffer} />
        </div>
      )}

      {status !== 'connected' && step.kind === 'show-answer' && (
        <div className="add-flow">
          <QRDisplay value={step.payload} label="Покажіть цей код хосту" />
          <p className="muted">Очікуємо, поки хост відсканує код…</p>
        </div>
      )}

      {status === 'connected' && (
        <>
          <ConnectionBadge label="Хост" status={status} rttMs={rttMs} />
          <PlayerList players={players} selfId={selfId} />
          <button type="button" onClick={() => sendReadyToggle(!self?.ready)}>
            {self?.ready ? 'Готовий ✓' : 'Позначити готовність'}
          </button>
          {gameStarted && <p className="banner">Гру розпочато!</p>}
          <DiagnosticsPanel log={log} onSend={sendChatTest} />
        </>
      )}

      {status === 'failed' && <p className="error-text">З'єднання з хостом втрачено.</p>}
    </div>
  );
}
