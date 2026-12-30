/** How full the Terrarium is. */
export type TerrariumRoom = {
  /** Dragonlings and incubating Eggs, which share the spaces. */
  used: number;
  capacity: number;
  /** Eggs in the dome. They fill its places from the left. */
  incubating: number;
  /** Places in the dome that the level has opened. */
  incubatorSlots: number;
};

export type StartRefusal = "full" | "domeBusy";
export type PlaceRefusal = StartRefusal | "locked" | "taken";

/** Why no Egg can start incubating, or undefined if one can. */
export function getStartRefusal({
  used,
  capacity,
  incubating,
  incubatorSlots,
}: TerrariumRoom): StartRefusal | undefined {
  if (used >= capacity) return "full";
  if (incubating >= incubatorSlots) return "domeBusy";
  return undefined;
}

/** Why an Egg cannot go into this place in the dome, counted from the left. */
export function getPlaceRefusal(
  place: number,
  room: TerrariumRoom,
): PlaceRefusal | undefined {
  if (place >= room.incubatorSlots) return "locked";
  return (
    getStartRefusal(room) ?? (place < room.incubating ? "taken" : undefined)
  );
}
