import { useState } from 'react';
import { Home } from './screens/Home';
import { HostLobby } from './screens/HostLobby';
import { Join } from './screens/Join';
import './App.css';

type View = { kind: 'home' } | { kind: 'host'; name: string } | { kind: 'join'; name: string };

function App() {
  const [view, setView] = useState<View>({ kind: 'home' });

  if (view.kind === 'host') return <HostLobby name={view.name} />;
  if (view.kind === 'join') return <Join name={view.name} />;
  return <Home onHost={(name) => setView({ kind: 'host', name })} onJoin={(name) => setView({ kind: 'join', name })} />;
}

export default App;
