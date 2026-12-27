import type { Client } from "colyseus.js";

export type ListedRoom = { name: string; clients: number };

/**
 * The rooms open on a server and how many players each one holds.
 *
 * Colyseus 0.16 took `getAvailableRooms` off the client, so the server lists
 * its rooms at `/rooms` instead.
 */
export async function listRooms(client: Client): Promise<ListedRoom[]> {
  const { data } = await client.http.get<ListedRoom[]>("rooms", {
    headers: { Accept: "application/json" },
  });

  return Array.isArray(data) ? data : [];
}
