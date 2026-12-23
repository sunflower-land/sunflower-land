import React, { useContext, useState } from "react";
import { useSelector } from "@xstate/react";

import { Box } from "components/ui/Box";
import { InnerPanel } from "components/ui/Panel";
import { Label } from "components/ui/Label";
import { PRE_ACTION_TICK_MS } from "features/game/lib/timerDisplay";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { hasVipAccess } from "features/game/lib/vipAccess";
import {
  getIslandName,
  type FactionName,
  type GameState,
  type IslandType,
} from "features/game/types/game";
import type { PlayerBadge } from "features/game/types/playerBadges";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useNow } from "lib/utils/hooks/useNow";

import goblinEmblem from "assets/icons/goblin_emblem.webp";
import bumpkinEmblem from "assets/icons/bumpkin_emblem.webp";
import sunflorianEmblem from "assets/icons/sunflorian_emblem.webp";
import nightshadeEmblem from "assets/icons/nightshade_emblem.webp";
import vipIcon from "assets/icons/vip.webp";
import basicIsland from "assets/icons/islands/basic.webp";
import springIsland from "assets/icons/islands/spring.webp";
import desertIsland from "assets/icons/islands/desert.webp";
import volcanoIsland from "assets/icons/islands/volcano.webp";
import swampIsland from "assets/icons/islands/swamp.webp";
import spookyIsland from "assets/icons/islands/spooky.webp";
import crystalIsland from "assets/icons/islands/crystal.webp";
import galaxyIsland from "assets/icons/islands/galaxy.webp";
import marbleIsland from "assets/icons/islands/marble.webp";
import { playActionSound } from "lib/utils/actionSounds";

const FACTION_EMBLEM_IMAGES: Record<FactionName, string> = {
  goblins: goblinEmblem,
  bumpkins: bumpkinEmblem,
  sunflorians: sunflorianEmblem,
  nightshades: nightshadeEmblem,
};

const ISLAND_IMAGES: Record<IslandType, string> = {
  basic: basicIsland,
  spring: springIsland,
  desert: desertIsland,
  volcano: volcanoIsland,
  swamp: swampIsland,
  spooky: spookyIsland,
  crystal: crystalIsland,
  galaxy: galaxyIsland,
  marble: marbleIsland,
};

const _selected = (state: MachineState) => state.context.state.settings.badge;
const _faction = (state: MachineState) => state.context.state.faction?.name;
const _island = (state: MachineState) => state.context.state.island.type;
const _vip = (state: MachineState) => state.context.state.vip;
const _inventory = (state: MachineState) => state.context.state.inventory;

/**
 * Pick the badge shown beside your name in the world [playerBadges.ts].
 * Nothing shows until one is picked; tapping the picked one hides it again.
 */
export const PlayerBadgePicker: React.FC = () => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);

  const selected = useSelector(gameService, _selected);
  const faction = useSelector(gameService, _faction);
  const island = useSelector(gameService, _island);
  const vip = useSelector(gameService, _vip);
  const inventory = useSelector(gameService, _inventory);
  // Live, so VIP running out locks its slot before it is tapped
  const now = useNow({ live: true, intervalMs: PRE_ACTION_TICK_MS });
  const [failed, setFailed] = useState(false);

  // VIP reads only these two fields [hasVipAccess]
  const isVip = hasVipAccess({ game: { vip, inventory } as GameState, now });

  const toggle = (badge: PlayerBadge) => {
    try {
      gameService.send({
        type: "badge.selected",
        badge: badge === selected ? undefined : badge,
      });
      playActionSound("equip");
      setFailed(false);
    } catch {
      // Not unlocked any more (VIP ran out between clock ticks)
      playActionSound("refuse");
      setFailed(true);
    }
  };

  return (
    <InnerPanel className="mb-2 mt-1 !px-2 !py-1">
      <p className="text-sm mb-0.5">{t("playerBadge.title")}</p>
      <p className="text-xs mb-1">{t("playerBadge.description")}</p>
      <div className="flex flex-wrap">
        {faction && (
          <Box
            image={FACTION_EMBLEM_IMAGES[faction]}
            isSelected={selected === "faction"}
            onClick={() => toggle("faction")}
            tooltip={t("playerBadge.faction")}
          />
        )}
        <Box
          image={vipIcon}
          isSelected={selected === "vip"}
          locked={!isVip}
          onClick={() => toggle("vip")}
          tooltip={isVip ? t("vip") : t("playerBadge.locked.vip")}
        />
        <Box
          image={ISLAND_IMAGES[island]}
          isSelected={selected === "island"}
          onClick={() => toggle("island")}
          tooltip={getIslandName(island)}
        />
      </div>
      {failed && (
        <Label type="danger" className="mt-1">
          {t("playerBadge.error")}
        </Label>
      )}
    </InnerPanel>
  );
};
