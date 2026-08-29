import { useState } from 'react';

type Props = {
  onHost: (name: string) => void;
  onJoin: (name: string) => void;
};

export function Home({ onHost, onJoin }: Props) {
  const [name, setName] = useState('');
  const trimmed = name.trim();

  return (
    <div className="screen screen--home">
      <h1>LAN QR Game</h1>
      <p className="muted">Гра без сервера: телефони з'єднуються напряму через WebRTC, а SDP-код передається QR-кодом.</p>
      <label className="field">
        <span>Ваше ім'я</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ім'я гравця" maxLength={24} />
      </label>
      <div className="actions">
        <button type="button" disabled={!trimmed} onClick={() => onHost(trimmed)}>
          Створити гру (хост)
        </button>
        <button type="button" disabled={!trimmed} onClick={() => onJoin(trimmed)}>
          Приєднатись (гість)
        </button>
      </div>
    </div>
  );
}
