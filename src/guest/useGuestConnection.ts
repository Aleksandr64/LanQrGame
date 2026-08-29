import { useCallback, useRef, useState } from 'react';
import { createPeerConnection } from '../webrtc/createPeerConnection';
import { decodeDescription, encodeDescription, waitForIceGatheringComplete } from '../webrtc/signaling';
import { parseEnvelope, type Envelope, type LogEntry, type Player } from '../protocol/messages';

const PING_INTERVAL_MS = 3000;

export type GuestStatus = 'idle' | 'gathering' | 'awaiting-host' | 'connected' | 'failed' | 'closed';

let logCounter = 0;

export function useGuestConnection(guestName: string) {
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const pingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [status, setStatus] = useState<GuestStatus>('idle');
  const [rttMs, setRttMs] = useState<number | null>(null);
  const [selfId, setSelfId] = useState<string | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [gameStarted, setGameStarted] = useState(false);
  const [log, setLog] = useState<LogEntry[]>([]);

  const appendLog = useCallback((text: string) => {
    logCounter += 1;
    setLog((prev) => [...prev.slice(-49), { id: `${Date.now()}-${logCounter}`, ts: Date.now(), text }]);
  }, []);

  const wireDataChannel = useCallback(
    (dc: RTCDataChannel) => {
      dcRef.current = dc;

      dc.onopen = () => {
        setStatus('connected');
        appendLog("Канал відкрито, надсилаємо привітання хосту...");
        dc.send(JSON.stringify({ type: 'hello', name: guestName } satisfies Envelope));
        pingTimerRef.current = setInterval(() => {
          if (dc.readyState === 'open') dc.send(JSON.stringify({ type: 'ping', ts: Date.now() } satisfies Envelope));
        }, PING_INTERVAL_MS);
      };

      dc.onclose = () => {
        setStatus('closed');
        if (pingTimerRef.current) clearInterval(pingTimerRef.current);
        appendLog("З'єднання з хостом закрито.");
      };

      dc.onmessage = (event) => {
        const envelope = parseEnvelope(event.data);
        if (!envelope) return;

        switch (envelope.type) {
          case 'welcome':
            setSelfId(envelope.playerId);
            setPlayers(envelope.players);
            appendLog('Ви приєдналися до кімнати.');
            break;
          case 'player-list':
            setPlayers(envelope.players);
            break;
          case 'chat-test':
            appendLog(`${envelope.from}: ${envelope.text}`);
            break;
          case 'game-start':
            setGameStarted(true);
            appendLog('Хост розпочав гру!');
            break;
          case 'pong':
            setRttMs(Date.now() - envelope.ts);
            break;
          case 'ping':
            dc.send(JSON.stringify({ type: 'pong', ts: envelope.ts } satisfies Envelope));
            break;
        }
      };
    },
    [appendLog, guestName],
  );

  const applyHostOffer = useCallback(
    async (offerPayload: string): Promise<string> => {
      const desc = decodeDescription(offerPayload);
      if (desc.type !== 'offer') throw new Error('Це не код запрошення (offer). Переконайтесь, що скануєте правильний QR хоста.');

      const pc = createPeerConnection();
      pcRef.current = pc;
      setStatus('gathering');

      pc.ondatachannel = (event) => wireDataChannel(event.channel);
      pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected') {
          setStatus('failed');
          appendLog("З'єднання з хостом втрачено.");
        }
      };

      await pc.setRemoteDescription(desc);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitForIceGatheringComplete(pc);
      setStatus('awaiting-host');

      return encodeDescription(pc.localDescription!);
    },
    [appendLog, wireDataChannel],
  );

  const sendReadyToggle = useCallback((ready: boolean) => {
    dcRef.current?.send(JSON.stringify({ type: 'ready-toggle', ready } satisfies Envelope));
  }, []);

  const sendChatTest = useCallback(
    (text: string) => {
      appendLog(`${guestName} (ви): ${text}`);
      dcRef.current?.send(JSON.stringify({ type: 'chat-test', text, from: guestName } satisfies Envelope));
    },
    [appendLog, guestName],
  );

  return { status, rttMs, selfId, players, gameStarted, log, applyHostOffer, sendReadyToggle, sendChatTest };
}
