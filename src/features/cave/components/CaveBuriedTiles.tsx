import React, { useRef, useState } from "react";

import type {
  CaveRecipeName,
  CaveTileType,
} from "features/game/types/caveRecipes";
import type { GameState, InventoryItemName } from "features/game/types/game";
import type { BeetleName } from "features/game/types/beetles";
import { BEETLE_RARITY_WEIGHTS } from "features/game/types/cavePatch";
import {
  ITEM_DETAILS,
  getTranslatedItemName,
} from "features/game/types/images";
import { getKeys } from "lib/object";
import { SUNNYSIDE } from "assets/sunnyside";
import { Label } from "components/ui/Label";
import { BoostsDisplay } from "components/ui/layouts/BoostsDisplay";
import { useAppTranslation } from "lib/i18n/useAppTranslations";

/** A representative item image for each recipe / buried tile kind. */
export const RECIPE_IMAGE: Record<CaveRecipeName, InventoryItemName> = {
  Mushroom: "Wild Mushroom",
  Beetle: "Green Beetle",
  Mud: "Mud",
};
export const TILE_IMAGE: Record<CaveTileType, string> = {
  Mushroom: ITEM_DETAILS["Wild Mushroom"].image,
  Beetle: ITEM_DETAILS["Green Beetle"].image,
  Mud: ITEM_DETAILS["Mud"].image,
};

/**
 * The chance of each Beetle kind in a patch's Beetle tiles.
 */
export const CaveBeetleOdds: React.FC<{
  odds?: Record<BeetleName, number>;
  state: GameState;
}> = ({ odds = BEETLE_RARITY_WEIGHTS, state }) => {
  const { t } = useAppTranslation();
  const [selected, setSelected] = useState<BeetleName>();
  const oddsAnchor = useRef<HTMLButtonElement>(null);

  return (
    <>
      <p className="text-xxs ml-1 mb-1">{t("cave.batch.beetleOdds")}</p>
      <div className="flex flex-wrap gap-1 ml-1 mb-1">
        {getKeys(BEETLE_RARITY_WEIGHTS).map((beetle) => {
          const base = BEETLE_RARITY_WEIGHTS[beetle];
          const chance = odds[beetle] ?? base;
          const label = (
            <Label
              key={beetle}
              type={chance === base ? "default" : "vibrant"}
              icon={ITEM_DETAILS[beetle].image}
            >
              {/* The icon's alt text is generic, so name the Beetle for
                  screen readers and hide the bare percentages from them. */}
              <span className="sr-only">
                {chance === base
                  ? t("cave.batch.beetleChance", {
                      beetle: getTranslatedItemName(beetle),
                      chance,
                    })
                  : t("cave.batch.beetleChanceBoosted", {
                      beetle: getTranslatedItemName(beetle),
                      chance,
                      base,
                    })}
              </span>
              <span aria-hidden>{`${chance}%`}</span>
            </Label>
          );
          if (chance === base) return label;

          const adjustment = chance - base;
          return (
            <div key={beetle} className="relative">
              <button
                ref={selected === beetle ? oddsAnchor : undefined}
                type="button"
                aria-expanded={selected === beetle}
                onClick={() =>
                  setSelected(selected === beetle ? undefined : beetle)
                }
              >
                {label}
              </button>
              <BoostsDisplay
                boosts={[
                  {
                    name: "Rare Breeds",
                    value: `${adjustment > 0 ? "+" : ""}${adjustment}%`,
                  },
                ]}
                base={{ value: `${base}%`, icon: ITEM_DETAILS[beetle].image }}
                show={selected === beetle}
                state={state}
                onClick={() => setSelected(undefined)}
                anchorRef={oddsAnchor}
                portalAlign="center"
              />
            </div>
          );
        })}
      </div>
    </>
  );
};

/**
 * What a patch buries: the count of each kind, plus the tiles already `dug`
 * of a patch being dug.
 */
export const CaveBuriedTiles: React.FC<{
  counts: Record<CaveTileType, number>;
  dug?: number;
}> = ({ counts, dug = 0 }) => {
  const { t } = useAppTranslation();

  return (
    <>
      <p className="text-xxs ml-1 mb-1">{t("cave.batch.buried")}</p>
      <div className="flex flex-wrap gap-1 ml-1 mb-1">
        {getKeys(counts).map((tile) => {
          const count = counts[tile];
          if (count <= 0) return null;
          return (
            <Label key={tile} type="default" icon={TILE_IMAGE[tile]}>
              {count}
            </Label>
          );
        })}
      </div>
      {/* Its own line, so the count isn't read as Shovels buried in the patch. */}
      {dug > 0 && (
        <Label
          type="default"
          icon={SUNNYSIDE.tools.sand_shovel}
          className="ml-1 mb-1"
        >
          {t("cave.batch.dug", { count: dug })}
        </Label>
      )}
    </>
  );
};
