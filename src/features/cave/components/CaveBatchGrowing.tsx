import React, { useRef, useState } from "react";

import {
  CAVE_RECIPES,
  type CaveTileType,
} from "features/game/types/caveRecipes";
import { getCavePatchComposition } from "features/game/types/cavePatch";
import type { CaveBatch, GameState } from "features/game/types/game";
import { ITEM_DETAILS } from "features/game/types/images";
import { SUNNYSIDE } from "assets/sunnyside";
import { secondsToString } from "lib/utils/time";

import { Box } from "components/ui/Box";
import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { InnerPanel } from "components/ui/Panel";
import {
  BoostsDisplay,
  type BoostRow,
} from "components/ui/layouts/BoostsDisplay";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { formatNumber } from "lib/utils/formatNumber";
import { getKeys } from "lib/object";
import powerup from "assets/icons/level_up.png";
import { RECIPE_IMAGE, TILE_IMAGE } from "./CaveBuriedTiles";

interface Props {
  batch: CaveBatch;
  game: GameState;
  now: number;
}

const TILE_LABELS = {
  Mushroom: "cave.batch.tile.mushrooms",
  Beetle: "cave.batch.tile.beetles",
  Mud: "cave.batch.tile.mud",
} as const;

const BatchTileCount: React.FC<{
  tile: CaveTileType;
  count: number;
  base: number;
  boosts: BoostRow[];
  game: GameState;
}> = ({ tile, count, base, boosts, game }) => {
  const { t } = useAppTranslation();
  const [boostAlignment, setBoostAlignment] = useState<"left" | "right">();
  const anchorRef = useRef<HTMLButtonElement>(null);
  const icon = TILE_IMAGE[tile];
  const boosted = boosts.length > 0;
  const content = (
    <>
      <img src={icon} className="size-[18px] shrink-0 object-contain" alt="" />
      {boosted && (
        <img src={SUNNYSIDE.icons.lightning} className="w-2 shrink-0" alt="" />
      )}
      <span>{t(TILE_LABELS[tile], { count: formatNumber(count) })}</span>
    </>
  );

  return (
    <Label type="default">
      {boosted ? (
        <button
          ref={anchorRef}
          type="button"
          className="flex min-h-7 cursor-pointer items-center gap-1 text-left"
          aria-expanded={!!boostAlignment}
          onClick={(event) => {
            const { left, width } = event.currentTarget.getBoundingClientRect();
            const alignment =
              left + width / 2 < window.innerWidth / 2 ? "left" : "right";
            setBoostAlignment(boostAlignment ? undefined : alignment);
          }}
        >
          {content}
        </button>
      ) : (
        <div className="flex min-h-7 items-center gap-1">{content}</div>
      )}
      {boostAlignment && (
        <BoostsDisplay
          boosts={boosts}
          base={{ value: formatNumber(base), icon }}
          show
          state={game}
          onClick={() => setBoostAlignment(undefined)}
          anchorRef={anchorRef}
          portalAlign={boostAlignment}
        />
      )}
    </Label>
  );
};

/**
 * The growing batch, laid out like a burning Lava Pit: the mix and time left,
 * what it is, what it will bury and a disabled action. There is no Gem/Coin
 * finish — instant batches would flood the market with Beetles.
 */
export const CaveBatchGrowing: React.FC<Props> = ({ batch, game, now }) => {
  const { t } = useAppTranslation();

  const image = ITEM_DETAILS[RECIPE_IMAGE[batch.recipe]].image;
  const { mudYieldMultiplier, composition } = CAVE_RECIPES[batch.recipe];
  const counts = getCavePatchComposition(batch.recipe, batch.skills);
  const { extraMushroomTiles = 0, extraBeetleTiles = 0 } = batch.skills ?? {};
  const tileBoosts = [
    { tile: "Mushroom", name: "Mushroom Bloom", amount: extraMushroomTiles },
    { tile: "Beetle", name: "Beetle Nest", amount: extraBeetleTiles },
  ] as const;
  const secondsLeft = Math.max(0, (batch.readyAt - now) / 1000);

  return (
    <InnerPanel className="mb-1">
      {/* Clear of the panel's close button in the top right. */}
      <div className="flex flex-wrap justify-between gap-1 ml-1 mr-8 mb-2">
        <Label type="default" icon={image}>
          {t(`cave.recipe.${batch.recipe}` as const)}
        </Label>
        <Label type="info" icon={SUNNYSIDE.icons.stopwatch}>
          {`${t("ready.in")}: ${secondsToString(secondsLeft, {
            length: "medium",
          })}`}
        </Label>
      </div>
      <div className="flex items-start mb-2 cursor-context-menu hover:brightness-100">
        <Box image={image} className="-mt-2 -mb-1" />
        <div className="flex flex-col items-start">
          {mudYieldMultiplier > 1 && (
            <Label
              type="success"
              icon={powerup}
              secondaryIcon={ITEM_DETAILS.Mud.image}
              className="mb-1"
            >
              {t("cave.recipe.mudYield", { multiplier: mudYieldMultiplier })}
            </Label>
          )}
          {batch.recipe !== "Mud" && (
            <p className="text-xs ml-0.5">
              {t(`cave.recipe.${batch.recipe}.description` as const)}
            </p>
          )}
        </div>
      </div>
      <p className="mb-1 ml-1 text-xxs">{t("cave.batch.buried")}</p>
      <div className="mb-1 ml-1 flex flex-wrap gap-1">
        {getKeys(counts)
          .filter((tile) => counts[tile] > 0)
          .map((tile) => (
            <BatchTileCount
              key={tile}
              tile={tile}
              count={counts[tile]}
              base={composition[tile]}
              boosts={tileBoosts
                .filter(
                  (boost) =>
                    boost.amount > 0 && (tile === "Mud" || tile === boost.tile),
                )
                .map(({ name, amount }) => ({
                  name,
                  label: name,
                  value: `${tile === "Mud" ? "−" : "+"}${formatNumber(amount)}`,
                }))}
              game={game}
            />
          ))}
      </div>
      <Button disabled className="mt-1">
        {t("cave.batch.growing")}
      </Button>
    </InnerPanel>
  );
};
