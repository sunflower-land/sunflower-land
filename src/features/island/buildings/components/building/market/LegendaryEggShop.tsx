import React, { useContext, useState } from "react";
import Decimal from "decimal.js-light";
import { useSelector } from "@xstate/react";
import { Button } from "components/ui/Button";
import { StackedPanelView } from "components/ui/StackedPanelView";
import * as Auth from "features/auth/lib/Provider";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { EGG_TIER_DETAILS } from "features/game/types/eggTierDetails";
import { EGG_TIERS, type EggTier } from "features/game/types/expeditionItems";
import { EGG_TIER_LABELS } from "features/terrarium/lib/eggTierLabels";
import { useAppTranslation } from "lib/i18n/useAppTranslations";

const _commonEggs = (state: MachineState) =>
  state.context.state.inventory["Common Dragon Egg"]?.toNumber() ?? 0;

const _rareEggs = (state: MachineState) =>
  state.context.state.inventory["Rare Dragon Egg"]?.toNumber() ?? 0;

const _legendaryEggs = (state: MachineState) =>
  Object.values(state.context.state.terrarium?.dragonlings ?? {}).filter(
    ({ status }) => status === "egg",
  ).length;

const _isPlaying = (state: MachineState) => state.matches("playing");

/** Testnet only: free Dragon Eggs to test with. */
export const LegendaryEggShop: React.FC = () => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);
  const { authService } = useContext(Auth.Context);
  const [tier, setTier] = useState<EggTier>("Common Dragon Egg");

  const owned: Record<EggTier, number> = {
    "Common Dragon Egg": useSelector(gameService, _commonEggs),
    "Rare Dragon Egg": useSelector(gameService, _rareEggs),
    "Legendary Dragon Egg": useSelector(gameService, _legendaryEggs),
  };
  const isPlaying = useSelector(gameService, _isPlaying);
  const { translatedName, description } = EGG_TIER_DETAILS[tier];

  const buy = () => {
    const authToken = authService.getSnapshot().context.user.rawToken as string;
    if (tier === "Legendary Dragon Egg") {
      gameService.send({
        type: "legendaryEgg.bought",
        effect: { type: "legendaryEgg.bought" },
        authToken,
      });
      return;
    }

    gameService.send({
      type: "dragonEgg.bought",
      effect: { type: "dragonEgg.bought", egg: tier },
      authToken,
    });
  };

  return (
    <StackedPanelView
      title={translatedName}
      selected
      details={
        <>
          <p className="text-xs ml-1">{description}</p>
          <p className="text-xs ml-1">{t("free")}</p>
        </>
      }
      options={EGG_TIERS.map((option) => ({
        id: option,
        image: EGG_TIER_DETAILS[option].image,
        count: new Decimal(owned[option]),
        caption: t(EGG_TIER_LABELS[option]),
        selected: tier === option,
        onClick: () => setTier(option),
      }))}
      action={
        <Button disabled={!isPlaying} onClick={buy}>
          {t("buy")}
        </Button>
      }
    />
  );
};
