export type TerrariumTrait = { id: string; rank: number };

export type TerrariumTraits = { name: string; traits: TerrariumTrait[] };

export type Terrarium = {
  level: number;
  traits: Record<string, TerrariumTraits>;
};

export const createInitialTerrarium = (): Terrarium => ({
  level: 1,
  traits: {},
});
