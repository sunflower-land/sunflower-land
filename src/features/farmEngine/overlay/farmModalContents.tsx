import React, { useContext, useState } from "react";
import { useSelector } from "@xstate/react";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { Context } from "features/game/GameProvider";
import type {
  MachineInterpreter,
  MachineState,
} from "features/game/lib/gameMachine";
import type { GameState, InventoryItemName } from "features/game/types/game";
import {
  FISH,
  FISH_DIFFICULTY,
  type FishName,
  type MarineMarvelName,
} from "features/game/types/fishing";
import { FishCaught } from "features/island/fisherman/FishCaught";
import { HoneyLevelPanel } from "features/game/expansion/components/resources/beehive/Beehive";
import {
  FlowerCongratulationsPanel,
  FlowerInstaGrowPanel,
} from "features/island/flowers/FlowerBed";
import { getFlowerReadyAt } from "features/game/lib/flowerBedReadiness";
import {
  getCurrentHoneyProduced,
  getCurrentSpeed,
} from "features/game/lib/beehiveProduction";
import { NPC_WEARABLES } from "lib/npcs";
import { gameAnalytics } from "lib/gameAnalytics";
import { getKeys } from "lib/object";
import { useNow } from "lib/utils/hooks/useNow";
import { playActionSound } from "lib/utils/actionSounds";

/**
 * Compact modal contents for Phase 4 interactions. These are simplified
 * stand-ins for the DOM's inline modal JSX (FlowerBed.tsx, Beehive.tsx,
 * FishermanNPC.tsx) — the flows and events are exact; the presentation is
 * leaner (parity gap tracked in the checklist).
 */

const _state = (state: MachineState) => state.context.state;

/** [FlowerBed.tsx] the shared insta-grow panel, priced from the live countdown. */
export const FlowerInstaGrow: React.FC<{ id: string; onClose: () => void }> = ({
  id,
  onClose,
}) => {
  const { gameService } = useContext(Context);
  const state = useSelector(gameService, _state);
  const now = useNow({ live: true });

  const flower = state.flowers.flowerBeds[id]?.flower;
  if (!flower) return null;

  const countdownSeconds = Math.max(
    (getFlowerReadyAt(flower, state) - now) / 1000,
    0,
  );

  return (
    <FlowerInstaGrowPanel
      id={id}
      flower={flower}
      countdownSeconds={countdownSeconds}
      onClose={onClose}
    />
  );
};

/** [FlowerBed.tsx] the shared discovery pages; OK harvests. */
export const FlowerCongratulations: React.FC<{
  id: string;
  onClose: () => void;
}> = ({ id, onClose }) => {
  const { gameService } = useContext(Context);
  const state = useSelector(gameService, _state);

  const flower = state.flowers.flowerBeds[id]?.flower;
  if (!flower) return null;

  return (
    <FlowerCongratulationsPanel
      flower={flower}
      onClose={() => {
        onClose();
        gameService.send({ type: "flower.harvested", id });
        playActionSound("harvest");
      }}
    />
  );
};

/** [Beehive.tsx] the shared honey-level panel for a part-full hive. */
export const BeehiveLevel: React.FC<{ id: string; onHarvest: () => void }> = ({
  id,
  onHarvest,
}) => {
  const { gameService } = useContext(Context);
  const state = useSelector(gameService, _state);
  const now = useNow({ live: true });

  const hive = state.beehives[id];
  if (!hive) return null;

  return (
    <HoneyLevelPanel
      honeyProduced={getCurrentHoneyProduced(hive, now)}
      currentSpeed={getCurrentSpeed(hive, now)}
      now={now}
      onHarvest={onHarvest}
    />
  );
};

type DifficultCatch = {
  name: FishName | MarineMarvelName;
  difficulty: number;
  amount: number;
};

/**
 * [FishermanNPC.tsx reelIn] the hard catches are noted BEFORE the map puzzle,
 * so a lost puzzle (map.missed drops them from `caught`) still lists them as
 * missed in FishCaught. Set when the puzzle opens, read once by the modal.
 */
let pendingDifficultCatch: DifficultCatch[] = [];

export const rememberDifficultCatch = (
  caught: Partial<Record<InventoryItemName, number>>,
) => {
  pendingDifficultCatch = getKeys(caught)
    .filter((fish): fish is FishName | MarineMarvelName => fish in FISH)
    .map((name) => {
      const difficulty = FISH_DIFFICULTY[name];
      if (!difficulty) return undefined;
      return { name, difficulty, amount: caught[name] ?? 0 };
    })
    .filter(Boolean) as DifficultCatch[];
};

/**
 * [FishermanNPC.tsx claim] reels the catch in. Run on the caught modal's
 * EXIT (as React's onExited does) so any way of closing it claims.
 */
export const claimFishingCatch = (gameService: MachineInterpreter) => {
  if (!gameService.getSnapshot().context.state.fishing.wharf.caught) return;
  // Catches are counted in units, so the first reel is "from none to some",
  // not a total of exactly 1.
  const countFishCaught = (activity: GameState["farmActivity"]) =>
    getKeys(FISH).reduce(
      (total, name) => total + (activity[`${name} Caught`] ?? 0),
      0,
    );
  const caughtBefore = countFishCaught(
    gameService.getSnapshot().context.state.farmActivity,
  );
  gameService.send({ type: "rod.reeled" });
  const reeled = gameService.getSnapshot();
  const caughtAfter = countFishCaught(reeled.context.state.farmActivity);
  if (caughtBefore === 0 && caughtAfter > 0) {
    gameAnalytics.trackMilestone({ event: "Tutorial:Fishing:Completed" });
  }
};

/** [FishermanNPC.tsx] FishCaught in Reelin' Roy's panel. */
export const FishermanCaught: React.FC<{ onClose: () => void }> = ({
  onClose,
}) => {
  const { gameService } = useContext(Context);
  const state = useSelector(gameService, _state);
  const [difficultCatch] = useState(() => {
    const noted = pendingDifficultCatch;
    pendingDifficultCatch = [];
    return noted;
  });

  const { fishing, farmActivity } = state;
  const close = onClose;

  return (
    <CloseButtonPanel
      onClose={close}
      bumpkinParts={NPC_WEARABLES["reelin roy"]}
    >
      <FishCaught
        state={state}
        caught={fishing.wharf.caught ?? {}}
        shrimpOnesieBonus={fishing.wharf.shrimpOnesieBonus}
        ottyBonus={fishing.wharf.ottyBonus}
        multiplier={fishing.wharf.multiplier}
        onClaim={close}
        farmActivity={farmActivity}
        difficultCatch={difficultCatch}
        maps={fishing.wharf.maps ?? {}}
      />
    </CloseButtonPanel>
  );
};
