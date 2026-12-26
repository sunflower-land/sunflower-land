import type { CollectibleName } from "../types/craftables";
import type { Collectibles } from "../types/game";

/**
 * Every instance from farm, home, both interior floors and the Pet House
 * decor. Common pets placed inside the Pet House live in a separate list.
 * Instances are returned as-is — callers
 * filter by `coordinates` / `readyAt` / `createdAt` as needed.
 *
 * Lives in its own module with only type imports so low-level files such as
 * `types/beds` can reuse it without creating an import cycle.
 */
export function getCollectiblesAcrossLocations<N extends CollectibleName>(
  game: {
    collectibles: Collectibles;
    home: { collectibles: Collectibles };
    petHouse?: { collectibles?: Collectibles };
    interior?: {
      ground: { collectibles: Collectibles };
      level_one?: { collectibles: Collectibles };
    };
  },
  name: N,
): NonNullable<Collectibles[N]> {
  const collectibles: NonNullable<Collectibles[N]> = [
    ...(game.collectibles[name] ?? []),
    ...(game.home.collectibles[name] ?? []),
    ...(game.interior?.ground.collectibles[name] ?? []),
    ...(game.interior?.level_one?.collectibles[name] ?? []),
    ...(game.petHouse?.collectibles?.[name] ?? []),
  ];
  return collectibles;
}
