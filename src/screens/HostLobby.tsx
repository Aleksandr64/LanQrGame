import { useCallback, useState } from 'react';
import { HOST_ID, useHostHub } from '../host/useHostHub';
import { QRDisplay } from '../components/QRDisplay';
import { QRScanner } from '../components/QRScanner';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { PlayerList } from '../components/PlayerList';
import { DiagnosticsPanel } from '../components/DiagnosticsPanel';

type AddFlow =
  | { kind: 'none' }
  | { kind: 'show-offer'; peerId: string; payload: string }
  | { kind: 'scan-answer'; peerId: string };

export function HostLobby({ name }: { name: string }) {
  const { players, peers, log, addGuestSlot, applyGuestAnswer, reconnectSlot, sendChatTest, toggleHostReady, startGame } =
    useHostHub(name);
  const [addFlow, setAddFlow] = useState<AddFlow>({ kind: 'none' });
  const [error, setError] = useState<string | null>(null);
  const [scanKey, setScanKey] = useState(0);

  const handleAddGuest = useCallback(async () => {
    setError(null);
    try {
      const { peerId, offerPayload } = await addGuestSlot();
      setAddFlow({ kind: 'show-offer', peerId, payload: offerPayload });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не вдалося створити запрошення.');
    }
  }, [addGuestSlot]);

  const handleScanResult = useCallback(
    async (value: string) => {
      if (addFlow.kind !== 'scan-answer') return;
      setError(null);
      try {
        await applyGuestAnswer(addFlow.peerId, value);
        setAddFlow({ kind: 'none' });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Не вдалося обробити код відповіді.');
        setScanKey((k) => k + 1);
      }
    },
    [addFlow, applyGuestAnswer],
  );

  const handleReconnect = useCallback(
    async (peerId: string) => {
      setError(null);
      try {
        const offerPayload = await reconnectSlot(peerId);
        setAddFlow({ kind: 'show-offer', peerId, payload: offerPayload });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Не вдалося перепідключити гравця.');
      }
    },
    [reconnectSlot],
  );

  const hostPlayer = players.find((p) => p.id === HOST_ID);

  return (
    <div className="screen screen--host">
      <h1>Кімната хоста</h1>

      <PlayerList players={players} selfId={HOST_ID} />

      {Object.values(peers).length > 0 && (
        <div className="peer-badges">
          {Object.values(peers).map((peer) => {
            const player = players.find((p) => p.id === peer.id);
            return (
              <div key={peer.id} className="peer-badge-row">
                <ConnectionBadge label={player?.name ?? `гравець ${peer.id.slice(0, 6)}`} status={peer.status} rttMs={peer.rttMs} />
                {peer.status === 'failed' && (
                  <button type="button" onClick={() => handleReconnect(peer.id)}>
                    Перепідключити
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {error && <p className="error-text">{error}</p>}

      {addFlow.kind === 'none' && (
        <button type="button" onClick={handleAddGuest}>
          + Додати гравця
        </button>
      )}

      {addFlow.kind === 'show-offer' && (
        <div className="add-flow">
          <QRDisplay value={addFlow.payload} label="1. Гість сканує цей код" />
          <button type="button" onClick={() => setAddFlow({ kind: 'scan-answer', peerId: addFlow.peerId })}>
            Далі: сканувати відповідь гостя
          </button>
        </div>
      )}

      {addFlow.kind === 'scan-answer' && (
        <div className="add-flow">
          <p>2. Наведіть камеру на QR-відповідь гостя</p>
          <QRScanner key={scanKey} active onResult={handleScanResult} />
        </div>
      )}

      <div className="actions">
        <button type="button" onClick={toggleHostReady}>
          {hostPlayer?.ready ? 'Готовий ✓' : 'Позначити готовність'}
        </button>
        <button type="button" onClick={startGame} disabled={players.length < 2}>
          Почати гру
        </button>
      </div>

      <DiagnosticsPanel log={log} onSend={sendChatTest} />
    </div>
  );
}
