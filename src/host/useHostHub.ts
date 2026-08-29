import { useCallback, useRef, useState } from 'react';
import { createPeerConnection } from '../webrtc/createPeerConnection';
import { decodeDescription, encodeDescription, waitForIceGatheringComplete } from '../webrtc/signaling';
import { parseEnvelope, type Envelope, type LogEntry, type Player } from '../protocol/messages';

export const HOST_ID = 'host';
const PING_INTERVAL_MS = 3000;

export type ConnStatus = 'gathering' | 'awaiting-answer' | 'connecting' | 'connected' | 'failed' | 'closed';

export type PeerView = {
  id: string;
  status: ConnStatus;
  rttMs: number | null;
};

type Slot = {
  pc: RTCPeerConnection;
  dc: RTCDataChannel;
  pingTimer: ReturnType<typeof setInterval> | null;
};

let logCounter = 0;

export function useHostHub(hostName: string) {
  const slotsRef = useRef<Map<string, Slot>>(new Map());
  const [players, setPlayers] = useState<Player[]>(() => [
    { id: HOST_ID, name: hostName, ready: false, isHost: true },
  ]);
  const playersRef = useRef<Player[]>(players);
  const [peers, setPeers] = useState<Record<string, PeerView>>({});
  const [log, setLog] = useState<LogEntry[]>([]);

  const appendLog = useCallback((text: string) => {
    logCounter += 1;
    setLog((prev) => [...prev.slice(-49), { id: `${Date.now()}-${logCounter}`, ts: Date.now(), text }]);
  }, []);

  // Side effects (dc.send/broadcast) must never live inside a setState updater —
  // React may invoke updaters more than once (StrictMode), which would double-send.
  // This keeps a synchronous mirror of the players list for that purpose.
  const updatePlayers = useCallback((updater: (prev: Player[]) => Player[]): Player[] => {
    const next = updater(playersRef.current);
    playersRef.current = next;
    setPlayers(next);
    return next;
  }, []);

  const setPeerView = useCallback((peerId: string, patch: Partial<PeerView>) => {
    setPeers((prev) => {
      const base: PeerView = prev[peerId] ?? { id: peerId, status: 'gathering', rttMs: null };
      return { ...prev, [peerId]: { ...base, ...patch } };
    });
  }, []);

  const broadcast = useCallback((envelope: Envelope, excludePeerId?: string) => {
    const payload = JSON.stringify(envelope);
    for (const [id, slot] of slotsRef.current) {
      if (id === excludePeerId) continue;
      if (slot.dc.readyState === 'open') slot.dc.send(payload);
    }
  }, []);

  const closeSlot = useCallback((peerId: string) => {
    const slot = slotsRef.current.get(peerId);
    if (!slot) return;
    if (slot.pingTimer) clearInterval(slot.pingTimer);
    slot.dc.close();
    slot.pc.close();
    slotsRef.current.delete(peerId);
  }, []);

  const wireDataChannel = useCallback(
    (peerId: string, dc: RTCDataChannel, pc: RTCPeerConnection) => {
      dc.onopen = () => {
        setPeerView(peerId, { status: 'connected' });
        appendLog(`Гравець (${peerId.slice(0, 6)}) під'єднався, канал відкрито.`);
        const pingTimer = setInterval(() => {
          if (dc.readyState === 'open') dc.send(JSON.stringify({ type: 'ping', ts: Date.now() } satisfies Envelope));
        }, PING_INTERVAL_MS);
        const slot = slotsRef.current.get(peerId);
        if (slot) slot.pingTimer = pingTimer;
      };

      dc.onclose = () => {
        setPeerView(peerId, { status: 'closed' });
        appendLog(`З'єднання з гравцем (${peerId.slice(0, 6)}) закрито.`);
      };

      pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected') {
          setPeerView(peerId, { status: 'failed' });
          appendLog(`З'єднання з гравцем (${peerId.slice(0, 6)}) втрачено.`);
        }
      };

      dc.onmessage = (event) => {
        const envelope = parseEnvelope(event.data);
        if (!envelope) return;

        switch (envelope.type) {
          case 'hello': {
            const next = updatePlayers((prev) => [
              ...prev,
              { id: peerId, name: envelope.name, ready: false, isHost: false },
            ]);
            dc.send(JSON.stringify({ type: 'welcome', playerId: peerId, players: next } satisfies Envelope));
            broadcast({ type: 'player-list', players: next } satisfies Envelope, peerId);
            appendLog(`${envelope.name} приєднався(лась).`);
            break;
          }
          case 'ready-toggle': {
            const next = updatePlayers((prev) => prev.map((p) => (p.id === peerId ? { ...p, ready: envelope.ready } : p)));
            broadcast({ type: 'player-list', players: next } satisfies Envelope);
            break;
          }
          case 'chat-test': {
            appendLog(`${envelope.from}: ${envelope.text}`);
            broadcast(envelope, peerId);
            break;
          }
          case 'pong': {
            setPeerView(peerId, { rttMs: Date.now() - envelope.ts });
            break;
          }
          case 'ping': {
            dc.send(JSON.stringify({ type: 'pong', ts: envelope.ts } satisfies Envelope));
            break;
          }
        }
      };
    },
    [appendLog, broadcast, setPeerView, updatePlayers],
  );

  const addGuestSlot = useCallback(async (): Promise<{ peerId: string; offerPayload: string }> => {
    const peerId = crypto.randomUUID();
    const pc = createPeerConnection();
    const dc = pc.createDataChannel('game');
    slotsRef.current.set(peerId, { pc, dc, pingTimer: null });
    wireDataChannel(peerId, dc, pc);
    setPeerView(peerId, { status: 'gathering', rttMs: null });

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitForIceGatheringComplete(pc);
    setPeerView(peerId, { status: 'awaiting-answer' });

    return { peerId, offerPayload: encodeDescription(pc.localDescription!) };
  }, [setPeerView, wireDataChannel]);

  const applyGuestAnswer = useCallback(
    async (peerId: string, answerPayload: string) => {
      const slot = slotsRef.current.get(peerId);
      if (!slot) throw new Error('Слот гравця не знайдено — спробуйте додати гравця ще раз.');
      const desc = decodeDescription(answerPayload);
      if (desc.type !== 'answer') throw new Error('Це не код відповіді (answer). Переконайтесь, що скануєте правильний QR.');
      await slot.pc.setRemoteDescription(desc);
      setPeerView(peerId, { status: 'connecting' });
    },
    [setPeerView],
  );

  const reconnectSlot = useCallback(
    async (peerId: string): Promise<string> => {
      closeSlot(peerId);
      const pc = createPeerConnection();
      const dc = pc.createDataChannel('game');
      slotsRef.current.set(peerId, { pc, dc, pingTimer: null });
      wireDataChannel(peerId, dc, pc);
      setPeerView(peerId, { status: 'gathering', rttMs: null });

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitForIceGatheringComplete(pc);
      setPeerView(peerId, { status: 'awaiting-answer' });

      return encodeDescription(pc.localDescription!);
    },
    [closeSlot, setPeerView, wireDataChannel],
  );

  const sendChatTest = useCallback(
    (text: string) => {
      appendLog(`${hostName} (ви): ${text}`);
      broadcast({ type: 'chat-test', text, from: hostName } satisfies Envelope);
    },
    [appendLog, broadcast, hostName],
  );

  const toggleHostReady = useCallback(() => {
    const next = updatePlayers((prev) => prev.map((p) => (p.id === HOST_ID ? { ...p, ready: !p.ready } : p)));
    broadcast({ type: 'player-list', players: next } satisfies Envelope);
  }, [broadcast, updatePlayers]);

  const startGame = useCallback(() => {
    appendLog('Хост розпочав гру.');
    broadcast({ type: 'game-start' } satisfies Envelope);
  }, [appendLog, broadcast]);

  return { players, peers, log, addGuestSlot, applyGuestAnswer, reconnectSlot, sendChatTest, toggleHostReady, startGame };
}
