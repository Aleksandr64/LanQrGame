import type { Player } from '../protocol/messages';

type Props = {
  players: Player[];
  selfId: string | null;
};

export function PlayerList({ players, selfId }: Props) {
  return (
    <ul className="player-list">
      {players.map((p) => (
        <li key={p.id} className={p.id === selfId ? 'player-list__self' : undefined}>
          <span>{p.name}</span>
          {p.isHost && <span className="tag">хост</span>}
          <span className={`ready-dot${p.ready ? ' ready-dot--on' : ''}`} title={p.ready ? 'Готовий' : 'Не готовий'} />
        </li>
      ))}
    </ul>
  );
}
