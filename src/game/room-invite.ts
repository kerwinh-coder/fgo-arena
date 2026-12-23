const ROOM_ID_PATTERN = /^[A-Za-z0-9_-]{1,100}$/;

/** Accept only bounded PeerJS room IDs; do not pass arbitrary URL text to PeerJS. */
export function isValidRoomId(value: string): boolean {
  return ROOM_ID_PATTERN.test(value);
}

/** Build a room invite while preserving the current page's path and other query parameters. */
export function createRoomInviteUrl(currentUrl: string, roomId: string): string {
  if (!isValidRoomId(roomId)) {
    throw new Error('Room ID is malformed.');
  }
  let url: URL;
  try {
    url = new URL(currentUrl);
  } catch {
    throw new Error('Current page URL is invalid.');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('Room invites require an HTTP or HTTPS page.');
  }
  url.searchParams.set('room', roomId);
  return url.toString();
}

/** Read a room ID from a pasted invitation URL without accepting arbitrary URL schemes. */
export function parseRoomInviteUrl(inviteUrl: string): string | null {
  if (inviteUrl.length > 4_096) return null;
  let url: URL;
  try {
    url = new URL(inviteUrl);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const roomId = url.searchParams.get('room');
  return roomId && isValidRoomId(roomId) ? roomId : null;
}
