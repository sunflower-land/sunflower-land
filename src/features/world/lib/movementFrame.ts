/**
 * The compact movement channel (PLAZA_SCALE).
 *
 * A client that joins with `protocol: MOVEMENT_PROTOCOL` receives the other
 * players' positions as binary room messages instead of in the state patch:
 * one frame per tick holding everyone in its scene who moved, in this layout:
 *
 *   byte 0          format version (MOVEMENT_FRAME_VERSION)
 *   then per mover  pid   uint16 little-endian (the player's `pid`)
 *                   x     int16  little-endian, whole world px
 *                   y     int16  little-endian, whole world px
 *
 * The server has an identical copy of this layout, and both test files assert
 * the same bytes for the same fixture. Change both or neither.
 */

/** Join option value that asks for positions on this channel. */
export const MOVEMENT_PROTOCOL = 2;

/** Room message type of the binary frames. */
export const MOVEMENT_MESSAGE = "m";

/**
 * Room message received once after joining when the channel is live:
 * `{ version, intervalMs }`, intervalMs being the time between frames.
 */
export const MOVEMENT_HELLO = "movement";

export const MOVEMENT_FRAME_VERSION = 1;

/** Bytes per mover: pid, x, y. */
export const MOVEMENT_ENTRY_BYTES = 6;

const INT16_MIN = -32768;
const INT16_MAX = 32767;

export type MovementEntry = { pid: number; x: number; y: number };

/** A position as the frame stores it: a whole number in int16 range. */
export function quantisePosition(value: number) {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round(value);
  if (rounded < INT16_MIN) return INT16_MIN;
  if (rounded > INT16_MAX) return INT16_MAX;
  return rounded;
}

/** Builds a frame. The client only decodes; this is for tests and tools. */
export function encodeMovementFrame(entries: readonly MovementEntry[]) {
  const bytes = new Uint8Array(1 + entries.length * MOVEMENT_ENTRY_BYTES);
  const view = new DataView(bytes.buffer);
  bytes[0] = MOVEMENT_FRAME_VERSION;

  let offset = 1;
  for (let i = 0; i < entries.length; i++) {
    const { pid, x, y } = entries[i];
    view.setUint16(offset, pid & 0xffff, true);
    view.setInt16(offset + 2, quantisePosition(x), true);
    view.setInt16(offset + 4, quantisePosition(y), true);
    offset += MOVEMENT_ENTRY_BYTES;
  }

  return bytes;
}

/**
 * Calls `onEntry` for every whole mover in the frame and returns how many
 * there were. A frame of another version is skipped (0).
 */
export function decodeMovementFrame(
  bytes: Uint8Array,
  onEntry: (pid: number, x: number, y: number) => void,
) {
  if (bytes.length < 1 || bytes[0] !== MOVEMENT_FRAME_VERSION) return 0;

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let count = 0;
  for (
    let offset = 1;
    offset + MOVEMENT_ENTRY_BYTES <= bytes.length;
    offset += MOVEMENT_ENTRY_BYTES
  ) {
    onEntry(
      view.getUint16(offset, true),
      view.getInt16(offset + 2, true),
      view.getInt16(offset + 4, true),
    );
    count++;
  }

  return count;
}
