import type { Server as HttpServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { familyMembers, profiles } from '../db/schema.ts';

interface ClientMeta {
  ws: WebSocket;
  uid: string;
  profileId: number;
  familyGroupId: number;
  displayName: string;
  role: string;
}

const familyRooms = new Map<number, Set<ClientMeta>>();

export function initRealtimeServer(httpServer: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const pathname = new URL(request.url || '/', 'http://localhost').pathname;
      if (pathname === '/ws') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    let clientMeta: ClientMeta | null = null;

    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as { type?: string; token?: string };
        if (msg.type === 'auth' && typeof msg.token === 'string') {
          const decoded = await adminAuth.verifyIdToken(msg.token);
          const profileRows = await db
            .select()
            .from(profiles)
            .where(eq(profiles.uid, decoded.uid))
            .limit(1);

          if (profileRows.length === 0) {
            ws.send(JSON.stringify({ type: 'auth:no_profile' }));
            return;
          }

          const profile = profileRows[0];
          const memberRows = await db
            .select()
            .from(familyMembers)
            .where(eq(familyMembers.profileId, profile.id))
            .limit(1);

          if (memberRows.length === 0) {
            ws.send(JSON.stringify({ type: 'auth:no_family' }));
            return;
          }

          const member = memberRows[0];

          // Remove any previous registration for this socket
          if (clientMeta) {
            familyRooms.get(clientMeta.familyGroupId)?.delete(clientMeta);
          }

          clientMeta = {
            ws,
            uid: decoded.uid,
            profileId: profile.id,
            familyGroupId: member.familyGroupId,
            displayName: member.displayName,
            role: member.role,
          };

          if (!familyRooms.has(member.familyGroupId)) {
            familyRooms.set(member.familyGroupId, new Set());
          }
          familyRooms.get(member.familyGroupId)!.add(clientMeta);

          ws.send(
            JSON.stringify({
              type: 'auth:ok',
              familyGroupId: member.familyGroupId,
              onlineCaregivers: getOnlineCaregivers(member.familyGroupId),
            }),
          );

          broadcastToFamily(member.familyGroupId, 'presence:update', {
            onlineCaregivers: getOnlineCaregivers(member.familyGroupId),
          });
        } else if (msg.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
        }
      } catch (err) {
        console.error('WebSocket message error:', err);
        ws.send(JSON.stringify({ type: 'auth:error', message: 'Token inválido' }));
      }
    });

    ws.on('close', () => {
      if (clientMeta) {
        const room = familyRooms.get(clientMeta.familyGroupId);
        if (room) {
          room.delete(clientMeta);
          if (room.size === 0) {
            familyRooms.delete(clientMeta.familyGroupId);
          } else {
            broadcastToFamily(clientMeta.familyGroupId, 'presence:update', {
              onlineCaregivers: getOnlineCaregivers(clientMeta.familyGroupId),
            });
          }
        }
      }
    });
  });

  return wss;
}

export function getOnlineCaregivers(
  familyGroupId: number,
): Array<{ profileId: number; displayName: string; role: string }> {
  const room = familyRooms.get(familyGroupId);
  if (!room) return [];
  const seen = new Map<number, { profileId: number; displayName: string; role: string }>();
  for (const client of room) {
    if (client.ws.readyState === WebSocket.OPEN) {
      seen.set(client.profileId, {
        profileId: client.profileId,
        displayName: client.displayName,
        role: client.role,
      });
    }
  }
  return Array.from(seen.values());
}

export function broadcastToFamily(
  familyGroupId: number,
  eventType: string,
  payload: Record<string, unknown> = {},
): void {
  const room = familyRooms.get(familyGroupId);
  if (!room) return;
  const serialized = JSON.stringify({
    type: eventType,
    payload,
    timestamp: new Date().toISOString(),
  });
  for (const client of room) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(serialized);
    }
  }
}
