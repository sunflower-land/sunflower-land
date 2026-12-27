import React, { useContext, useState } from "react";
import { useSelector } from "@xstate/react";
import confetti from "canvas-confetti";
import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { Modal } from "components/ui/Modal";
import { SUNNYSIDE } from "assets/sunnyside";
import giftIcon from "assets/icons/gift.png";
import { postEffect } from "features/game/actions/effect";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { Rewards } from "features/game/expansion/components/ClaimReward";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import type { Gift } from "features/game/types/playerGifts";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useOnMachineTransition } from "lib/utils/hooks/useOnMachineTransition";
import { playActionSound } from "lib/utils/actionSounds";
import { randomID } from "lib/utils/random";
import type { GiftProfile } from "../actions/giftData";
import { useGiftAccess } from "../hooks/useGifts";
import { InteractionBubble } from "./InteractionBubble";
import { GIFT_REWARD_AIRDROP } from "./SendGiftModal";

type Props = {
  gift: Gift;
  profile?: GiftProfile;
  /** You have today's gift left, and they still follow you back */
  canGiftBack: boolean;
  onGiftBack: () => void;
  onClose: () => void;
};

// A claim sent while the game is busy (e.g. other login rewards) is dropped
const _isPlaying = (state: MachineState) => state.matches("playing");

type ThanksStatus = "idle" | "sending" | "sent" | "failed";

/**
 * Someone sent you a gift: open it, then say thanks or send one back.
 */
export const ClaimGiftModal: React.FC<Props> = ({
  gift,
  profile,
  canGiftBack,
  onGiftBack,
  onClose,
}) => {
  const { t } = useAppTranslation();
  const { gameService, showAnimations } = useContext(Context);
  const { farmId, isVisiting, token } = useGiftAccess();
  const isPlaying = useSelector(gameService, _isPlaying);
  const [claimed, setClaimed] = useState(false);
  const [thanks, setThanks] = useState<ThanksStatus>("idle");

  const name = profile?.username ?? `#${gift.from}`;

  // Only this modal's gift can be mid-claim: it stays open until it lands
  useOnMachineTransition(
    gameService,
    "claimingGift",
    "claimingGiftSuccess",
    () => {
      setClaimed(true);
      playActionSound("claim_reward");
      if (showAnimations) confetti();
    },
  );

  const claim = () => {
    gameService.send({
      type: "playerGift.claimed",
      effect: { type: "playerGift.claimed", id: gift.id },
    });
  };

  const sayThanks = async () => {
    if (thanks === "sending" || thanks === "sent") return;

    setThanks("sending");

    try {
      await postEffect({
        effect: {
          type: "message.sent",
          recipientId: gift.from,
          message: t("gifts.reply.thanks"),
        },
        transactionId: randomID(),
        token,
        farmId,
      });

      setThanks("sent");
      playActionSound("chat");
    } catch {
      setThanks("failed");
      playActionSound("refuse");
    }
  };

  return (
    <Modal show onHide={onClose}>
      <CloseButtonPanel bumpkinParts={profile?.clothing} onClose={onClose}>
        <div className="flex flex-col gap-1.5 p-0.5">
          {!claimed && (
            <>
              <Label type="warning" icon={giftIcon} className="ml-1.5 mt-1">
                {t("gifts.received.label")}
              </Label>
              <p className="text-sm px-1">
                {t("gifts.received.title", { name })}
              </p>
              <p className="text-xs px-1">{t("gifts.received.description")}</p>
              <Rewards reward={GIFT_REWARD_AIRDROP} />
              {isVisiting && (
                <Label type="info">{t("gifts.received.visiting")}</Label>
              )}
              <Button disabled={isVisiting || !isPlaying} onClick={claim}>
                {t("gifts.received.claim")}
              </Button>
            </>
          )}

          {claimed && (
            <>
              <Label
                type="success"
                icon={SUNNYSIDE.icons.confirm}
                className="ml-1.5 mt-1"
              >
                {t("gifts.claimed.label")}
              </Label>
              <Rewards reward={GIFT_REWARD_AIRDROP} />
              <p className="text-xs px-1 pt-1">
                {t("gifts.reply.title", { name })}
              </p>
              <div className="flex flex-col items-end gap-2 px-1 pb-1.5">
                <InteractionBubble
                  direction="right"
                  type="chat"
                  compact
                  onClick={sayThanks}
                >
                  <div className="flex items-center gap-2 text-sm px-1">
                    <span>{t("gifts.reply.thanks")}</span>
                    {thanks === "sent" && (
                      <img
                        src={SUNNYSIDE.icons.confirm}
                        className="h-4"
                        alt=""
                      />
                    )}
                    {thanks === "sending" && (
                      <img src={SUNNYSIDE.icons.timer} className="h-4" alt="" />
                    )}
                  </div>
                </InteractionBubble>
                {canGiftBack && (
                  <InteractionBubble
                    direction="right"
                    type="chat"
                    compact
                    onClick={onGiftBack}
                  >
                    <div className="flex items-center gap-2 text-sm px-1">
                      <span>{t("gifts.reply.giftBack")}</span>
                      <img src={giftIcon} className="h-4" alt="" />
                    </div>
                  </InteractionBubble>
                )}
              </div>
              {thanks === "failed" && (
                <Label type="danger">{t("gifts.error")}</Label>
              )}
              <Button onClick={onClose}>{t("close")}</Button>
            </>
          )}
        </div>
      </CloseButtonPanel>
    </Modal>
  );
};
