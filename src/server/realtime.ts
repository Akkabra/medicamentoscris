import type { Server as HttpServer } from 'http';
import { WebSocketServer } from 'ws';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { familyMembers, profiles } from '../db/schema.ts';
import {
  broadcastToFamily,
  familyRooms,
  getOnlineCaregivers,
  type ClientMeta,
} from './realtime-hub.ts';

export { broadcastToFamily, getOnlineCaregivers };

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
