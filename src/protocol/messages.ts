export type Player = {
  id: string;
  name: string;
  ready: boolean;
  isHost: boolean;
};

export type LogEntry = { id: string; ts: number; text: string };

export type Envelope =
  | { type: 'hello'; name: string }
  | { type: 'welcome'; playerId: string; players: Player[] }
  | { type: 'player-list'; players: Player[] }
  | { type: 'ready-toggle'; ready: boolean }
  | { type: 'game-start' }
  | { type: 'ping'; ts: number }
  | { type: 'pong'; ts: number }
  | { type: 'chat-test'; text: string; from: string };

export function parseEnvelope(raw: string): Envelope | null {
  try {
    const data = JSON.parse(raw);
    if (typeof data?.type !== 'string') return null;
    return data as Envelope;
  } catch {
    return null;
  }
}
