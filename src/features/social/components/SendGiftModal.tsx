import React, { useState } from "react";
import { Loading } from "features/auth/components/Loading";
import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { Modal } from "components/ui/Modal";
import { ButtonPanel } from "components/ui/Panel";
import { SUNNYSIDE } from "assets/sunnyside";
import giftIcon from "assets/icons/gift.png";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { Rewards } from "features/game/expansion/components/ClaimReward";
import {
  GIFT_REWARD,
  getGiftDay,
  getNextGiftAt,
} from "features/game/types/playerGifts";
import { NPCIcon } from "features/island/bumpkin/components/NPC";
import type { TranslationKeys } from "lib/i18n/dictionaries/types";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useNow } from "lib/utils/hooks/useNow";
import { secondsToString } from "lib/utils/time";
import type { GiftsData } from "../actions/giftData";

type Props = {
  gifts?: GiftsData;
  loadFailed: boolean;
  /** Who to pick to begin with, when sending a gift back */
  initialFarmId?: number;
  pending: boolean;
  error?: TranslationKeys;
  onReload: () => void;
  onSend: (farmId: number) => void;
  onClose: () => void;
};

export const GIFT_REWARD_AIRDROP = {
  items: GIFT_REWARD.items,
  coins: GIFT_REWARD.coins,
  wearables: {},
  sfl: 0,
};

/** Pick a mutual follower and send them today's free gift. */
export const SendGiftModal: React.FC<Props> = ({
  gifts,
  loadFailed,
  initialFarmId,
  pending,
  error,
  onReload,
  onSend,
  onClose,
}) => {
  const { t } = useAppTranslation();
  const now = useNow({ live: true, intervalMs: 60_000 });
  const [picked, setPicked] = useState(initialFarmId);

  const Content = () => {
    if (loadFailed) {
      return (
        <>
          <Label type="danger">{t("gifts.error")}</Label>
          <Button onClick={onReload}>{t("reload")}</Button>
        </>
      );
    }

    if (!gifts) return <Loading />;

    const { mutuals, profiles } = gifts;
    const name = (farmId: number) => profiles[farmId]?.username ?? `#${farmId}`;
    // A gift sent yesterday no longer counts once the UTC day turns
    const sentToday =
      gifts.sentToday && getGiftDay(gifts.sentToday.sentAt) === getGiftDay(now)
        ? gifts.sentToday
        : undefined;
    const selected =
      picked !== undefined && mutuals.includes(picked) ? picked : undefined;

    if (sentToday) {
      return (
        <>
          <Label type="success" icon={SUNNYSIDE.icons.confirm}>
            {t("gifts.send.sent", { name: name(sentToday.to) })}
          </Label>
          <Label type="info" icon={SUNNYSIDE.icons.stopwatch}>
            {t("gifts.send.nextIn", {
              time: secondsToString((getNextGiftAt(now) - now) / 1000, {
                length: "medium",
              }),
            })}
          </Label>
          <Button onClick={onClose}>{t("close")}</Button>
        </>
      );
    }

    return (
      <>
        <p className="text-xs px-1">{t("gifts.send.description")}</p>
        <Rewards reward={GIFT_REWARD_AIRDROP} />
        <Label
          type="default"
          icon={SUNNYSIDE.icons.player_small}
          className="ml-1.5"
        >
          {t("gifts.send.pick")}
        </Label>
        {mutuals.length === 0 ? (
          <p className="text-xs px-1 pb-1">{t("gifts.send.noMutuals")}</p>
        ) : (
          <div className="flex flex-col max-h-[200px] overflow-y-auto scrollable pr-0.5">
            {mutuals.map((farmId) => {
              const clothing = profiles[farmId]?.clothing;

              return (
                <ButtonPanel
                  key={farmId}
                  selected={farmId === selected}
                  className="flex items-center gap-2"
                  onClick={() => setPicked(farmId)}
                >
                  {clothing ? (
                    <NPCIcon parts={clothing} />
                  ) : (
                    <img
                      src={SUNNYSIDE.icons.player}
                      className="w-6 m-1.5"
                      alt=""
                    />
                  )}
                  <span className="text-xs break-words min-w-0">
                    {name(farmId)}
                  </span>
                </ButtonPanel>
              );
            })}
          </div>
        )}
        {error && <Label type="danger">{t(error)}</Label>}
        <Button
          disabled={selected === undefined || pending}
          onClick={() => selected !== undefined && onSend(selected)}
        >
          <div className="flex items-center justify-center gap-1">
            <img src={giftIcon} className="h-5" alt="" />
            <span>
              {pending
                ? t("sending")
                : selected === undefined
                  ? t("gifts.send.button")
                  : t("gifts.send.buttonTo", { name: name(selected) })}
            </span>
          </div>
        </Button>
      </>
    );
  };

  return (
    <Modal show onHide={onClose}>
      <CloseButtonPanel title={t("gifts.send.title")} onClose={onClose}>
        <div className="flex flex-col gap-1.5 p-0.5">{Content()}</div>
      </CloseButtonPanel>
    </Modal>
  );
};
