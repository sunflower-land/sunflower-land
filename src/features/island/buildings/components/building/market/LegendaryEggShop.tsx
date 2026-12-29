import React, { useContext } from "react";
import Decimal from "decimal.js-light";
import { useSelector } from "@xstate/react";
import { Button } from "components/ui/Button";
import { StackedPanelView } from "components/ui/StackedPanelView";
import * as Auth from "features/auth/lib/Provider";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { EGG_TIER_DETAILS } from "features/game/types/eggTierDetails";
import { useAppTranslation } from "lib/i18n/useAppTranslations";

const { image, translatedName, description } =
  EGG_TIER_DETAILS["Legendary Dragon Egg"];

const _ownedEggs = (state: MachineState) =>
  Object.values(state.context.state.terrarium?.dragonlings ?? {}).filter(
    ({ status }) => status === "egg",
  ).length;

const _isPlaying = (state: MachineState) => state.matches("playing");

/** Testnet only: a free Legendary Egg to test with. */
export const LegendaryEggShop: React.FC = () => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);
  const { authService } = useContext(Auth.Context);

  const ownedEggs = useSelector(gameService, _ownedEggs);
  const isPlaying = useSelector(gameService, _isPlaying);

  const buy = () => {
    gameService.send({
      type: "legendaryEgg.bought",
      effect: { type: "legendaryEgg.bought" },
      authToken: authService.getSnapshot().context.user.rawToken as string,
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
      options={[
        {
          id: "Legendary Dragon Egg",
          image,
          count: new Decimal(ownedEggs),
          selected: true,
        },
      ]}
      action={
        <Button disabled={!isPlaying} onClick={buy}>
          {t("buy")}
        </Button>
      }
    />
  );
};
