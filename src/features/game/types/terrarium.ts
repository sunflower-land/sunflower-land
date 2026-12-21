export type TerrariumTrait = { id: string; rank: number };

export type TerrariumDragonling = { name: string; traits: TerrariumTrait[] };

export type Terrarium = {
  level: number;
  dragonlings: Record<string, TerrariumDragonling>;
};

export const createInitialTerrarium = (): Terrarium => ({
  level: 1,
  dragonlings: {},
});
