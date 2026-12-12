export interface WebSocketClientLike {
  readyState: number;
  send: (data: string) => void;
}

export interface ClientMeta {
  ws: WebSocketClientLike;
  uid: string;
  profileId: number;
  familyGroupId: number;
  displayName: string;
  role: string;
}

const WS_OPEN_STATE = 1;
export const familyRooms = new Map<number, Set<ClientMeta>>();

export function getOnlineCaregivers(
  familyGroupId: number,
): Array<{ profileId: number; displayName: string; role: string }> {
  const room = familyRooms.get(familyGroupId);
  if (!room) return [];
  const seen = new Map<number, { profileId: number; displayName: string; role: string }>();
  for (const client of room) {
    if (client.ws.readyState === WS_OPEN_STATE) {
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
    if (client.ws.readyState === WS_OPEN_STATE) {
      client.ws.send(serialized);
    }
  }
}
