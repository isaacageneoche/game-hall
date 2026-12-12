import { useEffect, useState } from 'react';
import { LobbyScreen } from './components/LobbyScreen';
import { PokerTableRoom } from './components/PokerTableRoom';
import {
  getOrCreatePlayerToken,
  getSavedPlayerName,
  savePlayerName,
} from './utils/session';

export default function App() {
  const [playerToken] = useState<string>(() => getOrCreatePlayerToken());
  const [savedName, setSavedName] = useState<string>(() => getSavedPlayerName());
  const [initialRoomCode] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').trim().toUpperCase().slice(0, 6);
  });

  const [activeRoom, setActiveRoom] = useState<{
    roomCode: string;
    playerName: string;
  } | null>(null);

  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const code = (params.get('room') || '').trim().toUpperCase();
      if (!code) {
        setActiveRoom(null);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleEnterRoom = (roomCode: string, playerName: string) => {
    savePlayerName(playerName);
    setSavedName(playerName);
    const url = new URL(window.location.href);
    url.searchParams.set('room', roomCode);
    window.history.pushState({}, '', url.toString());
    setActiveRoom({ roomCode, playerName });
  };

  const handleLeaveRoom = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    window.history.pushState({}, '', url.toString());
    setActiveRoom(null);
  };

  if (activeRoom) {
    return (
      <PokerTableRoom
        roomCode={activeRoom.roomCode}
        playerName={activeRoom.playerName}
        playerToken={playerToken}
        onLeaveRoom={handleLeaveRoom}
      />
    );
  }

  return (
    <LobbyScreen
      initialRoomCode={initialRoomCode}
      initialPlayerName={savedName}
      onEnterRoom={handleEnterRoom}
    />
  );
}
