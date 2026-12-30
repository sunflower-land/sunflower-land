import {
  FacebookIcon,
  FacebookShareButton,
  RedditIcon,
  RedditShareButton,
  TelegramIcon,
  TelegramShareButton,
  TwitterShareButton,
  XIcon,
} from "react-share";

import React, { useContext, useEffect, useState } from "react";
import { useSelector } from "@xstate/react";
import { Button } from "components/ui/Button";
import type { Equipped } from "features/game/types/bumpkin";
import type { IslandType } from "features/game/types/game";
import { hasRequiredIslandExpansion } from "features/game/lib/hasRequiredIslandExpansion";
import { onboardingAnalytics } from "lib/onboardingAnalytics";
import { mfTrack } from "lib/moonforgeAnalytics";
import { SUNNYSIDE } from "assets/sunnyside";
import { Label } from "components/ui/Label";
import { getKeys } from "lib/object";
import { LEVEL_EXPERIENCE } from "features/game/lib/level";
import { BUILDINGS } from "features/game/types/buildings";
import { ITEM_DETAILS } from "features/game/types/images";
import { translate } from "lib/i18n/translate";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useSound } from "lib/utils/hooks/useSound";
import { SEEDS } from "features/game/types/seeds";
import { getBuildingBumpkinLevelRequired } from "features/game/expansion/lib/buildingRequirements";
import { useTimeBasedFeatureAccess } from "lib/utils/hooks/useTimeBasedFeatureAccess";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { getAnimationUrl } from "features/world/lib/animations";
import { PhotoPreview } from "features/photoMode/PhotoMode";
import type { Photo } from "features/photoMode/lib/capture";
import { drawLevelUpCard } from "../lib/levelUpCard";

/** Printed on the card, so whoever is shown it knows what it is. */
const WEBSITE = "sunflower-land.com";
/** The most crops and collectibles offered to the card. */
const CARD_COLLECTIBLES = 8;
const CARD_CROPS = 6;

const _username = (state: MachineState) => state.context.state.username;
const _crops = (state: MachineState) => state.context.state.crops;
const _collectibles = (state: MachineState) => state.context.state.collectibles;

type Unlock = {
  text: string;
  icon: string;
  requiredIsland?: IslandType;
  /** Something grown: only these go on the level-up card. */
  isCrop?: boolean;
};

const BONUS_UNLOCKS: Record<number, Unlock[]> = {
  3: [
    {
      text: "Travel",
      icon: SUNNYSIDE.icons.worldIcon,
    },
  ],
  5: [
    {
      text: "Fishing",
      icon: SUNNYSIDE.tools.fishing_rod,
    },
  ],
  10: [
    {
      text: "Trading",
      icon: SUNNYSIDE.icons.player,
    },
  ],
};

function generateUnlockLabels(): Record<number, Unlock[]> {
  const levels = getKeys(LEVEL_EXPERIENCE);
  const seeds = SEEDS;

  const unlocks = levels.reduce(
    (acc, id) => {
      const level = Number(id);
      const crops = getKeys(seeds)
        .filter((seedName) => {
          // Legacy unlock table (LEVEL_EXPERIENCE), so requirements are pre-ascension.
          const req = seeds[seedName].bumpkinLevel;
          return req.ascension === 0 && req.level === level;
        })
        .map((seedName) => {
          const name = seeds[seedName].yield ?? seedName;
          return {
            text: name,
            icon: ITEM_DETAILS[name].image,
            isCrop: true,
          };
        });

      const buildings = getKeys(BUILDINGS)
        .filter((name) => {
          const req = getBuildingBumpkinLevelRequired(name);
          return req.ascension === 0 && req.level === level;
        })
        .map((name) => ({
          text: name,
          icon: ITEM_DETAILS[name].image,
          requiredIsland: BUILDINGS[name].requiredIsland,
        }));

      const bonus = BONUS_UNLOCKS[level] ?? [];

      return {
        ...acc,
        [level]: [...bonus, ...crops, ...buildings],
      };
    },
    {} as Record<number, Unlock[]>,
  );

  return unlocks;
}

const LEVEL_UP_UNLOCKS = generateUnlockLabels();
const LEVEL_UP_MESSAGES: Record<number, string> = {
  2: translate("levelUp.2"),
  3: translate("levelUp.3"),
  4: translate("levelUp.4"),
  5: translate("levelUp.5"),
  6: translate("levelUp.6"),
  7: translate("levelUp.7"),
  8: translate("levelUp.8"),
  9: translate("levelUp.9"),
  10: translate("levelUp.10"),
  11: translate("levelUp.11"),
  12: translate("levelUp.12"),
  13: translate("levelUp.13"),
  14: translate("levelUp.14"),
  15: translate("levelUp.15"),
  16: translate("levelUp.16"),
  17: translate("levelUp.17"),
  18: translate("levelUp.18"),
  19: translate("levelUp.19"),
  20: translate("levelUp.20"),
  21: translate("levelUp.21"),
  22: translate("levelUp.22"),
  23: translate("levelUp.23"),
  24: translate("levelUp.24"),
  25: translate("levelUp.25"),
  26: translate("levelUp.26"),
  27: translate("levelUp.27"),
  28: translate("levelUp.28"),
  29: translate("levelUp.29"),
  30: translate("levelUp.30"),
  31: translate("levelUp.31"),
  32: translate("levelUp.32"),
  33: translate("levelUp.33"),
  34: translate("levelUp.34"),
  35: translate("levelUp.35"),
  36: translate("levelUp.36"),
  37: translate("levelUp.37"),
  38: translate("levelUp.38"),
  39: translate("levelUp.39"),
  40: translate("levelUp.40"),
  41: translate("levelUp.41"),
  42: translate("levelUp.42"),
  43: translate("levelUp.43"),
  44: translate("levelUp.44"),
  45: translate("levelUp.45"),
  46: translate("levelUp.46"),
  47: translate("levelUp.47"),
  48: translate("levelUp.48"),
  49: translate("levelUp.49"),
  50: translate("levelUp.50"),
  51: translate("levelUp.51"),
  52: translate("levelUp.52"),
  53: translate("levelUp.53"),
  54: translate("levelUp.54"),
  55: translate("levelUp.55"),
  56: translate("levelUp.56"),
  57: translate("levelUp.57"),
  58: translate("levelUp.58"),
  59: translate("levelUp.59"),
  60: translate("levelUp.60"),
};

interface Props {
  level: number;
  /** The last level the player was shown: one meal can skip several. */
  previousLevel: number;
  island: IslandType;
  onClose: () => void;
  wearables: Equipped;
  // When set, this is a within-ascension level-up (level is 1..50 of this ascension).
  ascension?: number;
}
export const LevelUp: React.FC<Props> = ({
  level,
  previousLevel,
  island,
  onClose,
  wearables,
  ascension,
}) => {
  "use no memo";

  const { t } = useAppTranslation();
  const button = useSound("button");
  const hasTerrarium = useTimeBasedFeatureAccess("DRAGONLINGS");

  useEffect(() => {
    mfTrack("bumpkin_leveled_up", { new_level: level });
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { gameService } = useContext(Context);
  const username = useSelector(gameService, _username);
  const plots = useSelector(gameService, _crops);
  const placed = useSelector(gameService, _collectibles);
  const [card, setCard] = useState<Photo>();

  const shareMessage = ascension
    ? `Just reached level ${level} of Ascension ${ascension} in Sunflower Land! So proud of my progress in this game. 🌻🚀 \n\n https://www.sunflower-land.com \n\n #SunflowerLand #LevelUp`
    : `Just reached level ${level} in Sunflower Land! So proud of my progress in this game. 🌻🚀 \n\n https://www.sunflower-land.com \n\n #SunflowerLand #LevelUp`;

  const clicked = (method: "Reddit" | "Twitter" | "Telegram" | "Facebook") => {
    button.play();
    // https://developers.google.com/analytics/devguides/collection/ga4/reference/events?sjid=18434190870996612736-AP&client_type=gtag#share
    onboardingAnalytics.logEvent("share", {
      method,
      content_type: "text",
      item_id: "level_up",
    });
  };

  // Crop/building unlocks are keyed by legacy levels; ascension within-levels grant none.
  const unlocks = ascension
    ? []
    : getKeys(LEVEL_UP_UNLOCKS)
        .filter((id) => Number(id) > previousLevel && Number(id) <= level)
        .flatMap((id) => LEVEL_UP_UNLOCKS[id])
        .filter(
          // Only what the player can build: no Terrarium before its launch, and
          // no buildings from an island they have not reached.
          ({ text, requiredIsland }) =>
            (text !== "Terrarium" || hasTerrarium) &&
            hasRequiredIslandExpansion(island, requiredIsland),
        );

  const cardTitle = t("level.number", { level });
  const cardSeed = level + (ascension ?? 0) * 101;
  const bumpkinSheet = getAnimationUrl(wearables, ["idle-small"]);
  // Crops the level unlocked, then what the farm is growing, then sunflowers.
  const cardCrops = [
    ...new Set([
      ...unlocks.flatMap(({ icon, isCrop }) => (isCrop ? [icon] : [])),
      ...Object.values(plots).flatMap(({ crop }) =>
        crop ? [ITEM_DETAILS[crop.name].image] : [],
      ),
      ITEM_DETAILS.Sunflower.image,
    ]),
  ]
    .slice(0, CARD_CROPS)
    .join("|");
  // A different handful of the farm's collectibles each level.
  const owned = getKeys(placed)
    .filter((name) => placed[name]?.some((item) => !!item.coordinates))
    .sort();
  const cardCollectibles = owned
    .map((_, index) => owned[(index + cardSeed) % owned.length])
    .slice(0, CARD_COLLECTIBLES)
    .map((name) => ITEM_DETAILS[name].image)
    .join("|");

  // The card is drawn once per level; without it the screen is as it was.
  useEffect(() => {
    let stale = false;
    drawLevelUpCard({
      title: cardTitle,
      name: username,
      footer: WEBSITE,
      rank: ascension
        ? { icon: ITEM_DETAILS["Ascension Shard"].image, count: ascension }
        : undefined,
      seed: cardSeed,
      bumpkinSheet,
      crops: cardCrops.split("|").filter(Boolean),
      collectibles: cardCollectibles.split("|").filter(Boolean),
    })
      .then((drawn) => {
        if (stale) URL.revokeObjectURL(drawn.url);
        else setCard(drawn);
      })
      .catch(() => undefined);
    return () => {
      stale = true;
    };
  }, [
    cardTitle,
    username,
    ascension,
    cardSeed,
    bumpkinSheet,
    cardCrops,
    cardCollectibles,
  ]);

  // The card's object URL lives as long as the card is shown.
  useEffect(() => {
    if (!card) return;
    return () => URL.revokeObjectURL(card.url);
  }, [card]);

  const download = () => {
    if (!card) return;
    const link = document.createElement("a");
    link.href = card.url;
    link.download = ascension
      ? `sunflower-land-ascension-${ascension}-level-${level}.png`
      : `sunflower-land-level-${level}.png`;
    link.click();
  };

  return (
    <div className="flex flex-col items-center">
      {card && <PhotoPreview photo={card} alt={cardTitle} maxHeight={0.4} />}
      <p className="text-sm my-1 text-center">
        {ascension
          ? t("levelUp.ascension", { ascension, level })
          : (LEVEL_UP_MESSAGES[level] ?? "Wow, I am lost for words!")}
      </p>
      {unlocks.length > 0 && (
        <div className="mt-2">
          <p className="text-xxs text-center">{t("unlocked")}</p>
          <div className="flex flex-wrap justify-center items-center mt-2 space-x-3">
            {unlocks.map((unlock) => (
              <Label
                key={unlock.text}
                className="mb-2"
                type="default"
                icon={unlock.icon}
              >
                {unlock.text}
              </Label>
            ))}
          </div>
        </div>
      )}
      {level >= 6 && (
        <>
          <div className="flex mb-1 underline">
            <p className="text-xxs">{t("share")}</p>
          </div>
          <div className="flex">
            <TwitterShareButton
              url={" "}
              title={shareMessage}
              className="mr-1"
              onClick={() => clicked("Twitter")}
            >
              <XIcon size={40} round />
            </TwitterShareButton>
            <TelegramShareButton
              url={" "}
              title={shareMessage}
              className="mr-1"
              onClick={() => clicked("Telegram")}
            >
              <TelegramIcon size={40} round />
            </TelegramShareButton>
            <FacebookShareButton
              url={"sunflower-land.com"}
              className="mr-1"
              onClick={() => clicked("Facebook")}
            >
              <FacebookIcon size={40} round />
            </FacebookShareButton>
            <RedditShareButton
              url={" "}
              title={shareMessage}
              onClick={() => clicked("Reddit")}
            >
              <RedditIcon size={40} round />
            </RedditShareButton>
          </div>
        </>
      )}
      <div className="flex w-full gap-1 mt-2">
        {card && (
          <Button variant="secondary" onClick={download}>
            {t("levelUp.download")}
          </Button>
        )}
        <Button onClick={onClose}>{t("ok")}</Button>
      </div>
    </div>
  );
};
