import { useEffect, useRef, useState } from 'react';
import { auth } from '../lib/firebase.ts';
import type { OnlineCaregiver } from '../types/app.ts';

export function useFamilyRealtime(
  enabled: boolean,
  isOnline: boolean,
  onSyncNeeded: () => void,
) {
  const [wsConnected, setWsConnected] = useState(false);
  const [onlineCaregivers, setOnlineCaregivers] = useState<OnlineCaregiver[]>([]);
  const onSyncRef = useRef(onSyncNeeded);
  onSyncRef.current = onSyncNeeded;

  useEffect(() => {
    if (!enabled || !isOnline) {
      setWsConnected(false);
      return;
    }

    let closedByCleanup = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;
    let fallbackPollTimer: number | null = null;
    let attempt = 0;

    const startFallbackPoll = () => {
      if (fallbackPollTimer) return;
      fallbackPollTimer = window.setInterval(() => {
        if (document.visibilityState === 'visible') {
          onSyncRef.current();
        }
      }, 15000);
    };

    const stopFallbackPoll = () => {
      if (fallbackPollTimer) {
        clearInterval(fallbackPollTimer);
        fallbackPollTimer = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        onSyncRef.current();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const connect = async () => {
      if (closedByCleanup) return;
      try {
        await auth.authStateReady();
        const user = auth.currentUser;
        if (!user) return;
        const token = await user.getIdToken();
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        ws = new WebSocket(`${proto}//${window.location.host}/ws`);

        ws.onopen = () => {
          attempt = 0;
          ws?.send(JSON.stringify({ type: 'auth', token }));
          pingTimer = window.setInterval(() => {
            if (ws?.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'ping' }));
            }
          }, 25000);
        };

        ws.onmessage = (evt) => {
          try {
            const msg = JSON.parse(evt.data) as {
              type?: string;
              onlineCaregivers?: OnlineCaregiver[];
              payload?: { onlineCaregivers?: OnlineCaregiver[] };
            };
            if (msg.type === 'auth:ok') {
              setWsConnected(true);
              stopFallbackPoll();
              if (msg.onlineCaregivers) setOnlineCaregivers(msg.onlineCaregivers);
            } else if (msg.type === 'presence:update') {
              if (msg.payload?.onlineCaregivers) {
                setOnlineCaregivers(msg.payload.onlineCaregivers);
              }
            } else if (msg.type === 'family:sync') {
              onSyncRef.current();
            }
          } catch {
            // Ignore malformed message
          }
        };

        ws.onclose = () => {
          setWsConnected(false);
          startFallbackPoll();
          if (pingTimer) {
            clearInterval(pingTimer);
            pingTimer = null;
          }
          if (!closedByCleanup && attempt < 4) {
            const delay = Math.min(20000, 2000 * Math.pow(1.8, attempt));
            attempt += 1;
            reconnectTimer = window.setTimeout(() => {
              void connect();
            }, delay);
          }
        };
      } catch {
        setWsConnected(false);
        startFallbackPoll();
      }
    };

    void connect();

    return () => {
      closedByCleanup = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pingTimer) clearInterval(pingTimer);
      stopFallbackPoll();
      if (ws) ws.close();
    };
  }, [enabled, isOnline]);

  return { wsConnected, onlineCaregivers };
}
