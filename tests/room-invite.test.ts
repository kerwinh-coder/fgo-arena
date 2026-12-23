import { describe, expect, it } from 'vitest';
import {
  createRoomInviteUrl,
  isValidRoomId,
  parseRoomInviteUrl,
} from '../src/game/room-invite';

describe('room invitation URLs', () => {
  it('builds an invitation while preserving the page path and other query parameters', () => {
    const invite = createRoomInviteUrl(
      'https://kerwinh-coder.github.io/fgo-arena/?theme=dark#arena',
      'peer_room-123',
    );
    const parsed = new URL(invite);
    expect(parsed.pathname).toBe('/fgo-arena/');
    expect(parsed.searchParams.get('theme')).toBe('dark');
    expect(parsed.searchParams.get('room')).toBe('peer_room-123');
    expect(parsed.hash).toBe('#arena');
  });

  it('accepts only bounded safe PeerJS room identifiers', () => {
    expect(isValidRoomId('abc-123_DEF')).toBe(true);
    expect(isValidRoomId('a'.repeat(100))).toBe(true);
    for (const value of ['', 'a'.repeat(101), 'with space', 'https://example.com', '../room', 'room?x=1']) {
      expect(isValidRoomId(value)).toBe(false);
    }
  });

  it('extracts valid IDs only from HTTP(S) invite URLs', () => {
    expect(parseRoomInviteUrl('https://example.com/fgo-arena/?room=abc_123')).toBe('abc_123');
    expect(parseRoomInviteUrl('http://localhost:5173/?room=room-1')).toBe('room-1');
    expect(parseRoomInviteUrl('javascript:alert(1)?room=abc')).toBeNull();
    expect(parseRoomInviteUrl('https://example.com/?room=bad%20id')).toBeNull();
    expect(parseRoomInviteUrl('https://example.com/?room=' + 'x'.repeat(101))).toBeNull();
    expect(parseRoomInviteUrl('not a URL')).toBeNull();
    expect(parseRoomInviteUrl('https://example.com/?room=ok'.padEnd(4_097, 'x'))).toBeNull();
  });

  it('rejects malformed invite creation inputs', () => {
    expect(() => createRoomInviteUrl('not a URL', 'abc')).toThrow('Current page URL is invalid.');
    expect(() => createRoomInviteUrl('javascript:alert(1)', 'abc')).toThrow('HTTP or HTTPS');
    expect(() => createRoomInviteUrl('https://example.com', '../room')).toThrow('Room ID is malformed.');
  });
});
