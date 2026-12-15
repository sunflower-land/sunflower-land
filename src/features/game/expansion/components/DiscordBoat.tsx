import React, { useContext, useState } from "react";
import { SUNNYSIDE } from "assets/sunnyside";
import { Label } from "components/ui/Label";
import { Button } from "components/ui/Button";
import { useSelector } from "@xstate/react";
import { Context } from "features/game/GameProvider";
import { discordOAuth } from "features/auth/actions/oauth";
import { ClaimReward } from "./ClaimReward";
import { BONUSES } from "features/game/types/bonuses";
import { gameAnalytics } from "lib/gameAnalytics";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import type { MachineState } from "features/game/lib/gameMachine";

const _gameMachineState = (state: MachineState) => state;

export const DiscordBonus: React.FC<{ onClose: () => void }> = ({
  onClose,
}) => {
  const { gameService } = useContext(Context);
  const gameState = useSelector(gameService, _gameMachineState);

  const { t } = useAppTranslation();

  const initialState = (): "connected" | "noDiscord" | "claim" | "claimed" => {
    if (
      BONUSES["discord-signup"].isClaimed(gameState.context.state) &&
      gameState.context.discordId
    ) {
      return "claimed";
    }

    if (gameState.context.discordId) {
      return "connected";
    }

    return "noDiscord";
  };

  const [state, setState] = useState<
    "connected" | "noDiscord" | "claim" | "claimed"
  >(initialState());

  const oauth = () => {
    discordOAuth({ nonce: gameState.context.oauthNonce });
  };

  const acknowledge = () => {
    setState("claim");
  };

  const claim = () => {
    // Fire event
    gameService.send({ type: "bonus.claimed", name: "discord-signup" });

    gameAnalytics.trackMilestone({ event: "Reward:DiscordSignup:Claimed" });

    onClose();
  };

  if (state === "claimed") {
    return (
      <>
        <div className="p-2">
          <p className="text-sm mb-2">{t("discord.bonus.niceHat")}</p>
          <p className="text-sm mb-2">{t("discord.bonus.attentionEvents")}</p>
        </div>
      </>
    );
  }

  if (state === "claim") {
    return (
      <ClaimReward
        onClaim={claim}
        reward={{
          id: "discord-bonus",
          items: BONUSES["discord-signup"].reward.inventory,
          wearables: BONUSES["discord-signup"].reward.wearables,
          sfl: 0,
          coins: 0,
        }}
      />
    );
  }

  if (state === "connected") {
    return (
      <>
        <div className="p-2">
          <Label
            className="mb-2"
            type="warning"
            icon={SUNNYSIDE.decorations.treasure_chest}
          >
            {t("discord.bonus.bonusReward")}
          </Label>
          <p className="text-xs mb-2">{t("discord.bonus.enjoyCommunity")}</p>
          <p className="text-xs mb-2">{t("discord.bonus.payAttention")}</p>
        </div>
        <Button onClick={acknowledge}>{t("claim.gift")}</Button>
      </>
    );
  }

  return (
    <>
      <div className="p-2">
        <Label
          className="mb-2"
          type="warning"
          icon={SUNNYSIDE.decorations.treasure_chest}
        >
          {t("discord.bonus.bonusReward")}
        </Label>
        <p className="text-xs mb-2">{t("discord.bonus.communityInfo")}</p>
        <p className="text-xs mb-2">{t("discord.bonus.farmingTips")}</p>
        <p className="text-xs mb-2">{t("discord.bonus.freeGift")}</p>
      </div>
      <Button onClick={oauth}>{t("discord.bonus.connect")}</Button>
    </>
  );
};
