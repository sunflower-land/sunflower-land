import React from "react";
import { Button } from "components/ui/Button";
import { SUNNYSIDE } from "assets/sunnyside";
import giftIcon from "assets/icons/gift.png";
import { PIXEL_SCALE } from "features/game/lib/constants";
import type { Gift } from "features/game/types/playerGifts";
import { NPCIcon } from "features/island/bumpkin/components/NPC";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import type { GiftProfile } from "../actions/giftData";
import { InteractionBubble } from "./InteractionBubble";

/** A gift waiting to be opened, pinned above the feed. */
export const GiftReceivedCard: React.FC<{
  gift: Gift;
  profile?: GiftProfile;
  onOpen: () => void;
}> = ({ gift, profile, onOpen }) => {
  const { t } = useAppTranslation();

  return (
    <InteractionBubble direction="left" type="gift" onClick={onOpen}>
      <div className="flex items-center gap-1">
        <div className="-ml-1 shrink-0">
          {profile?.clothing ? (
            <NPCIcon parts={profile.clothing} width={PIXEL_SCALE * 14} />
          ) : (
            <img src={SUNNYSIDE.icons.player} className="w-6 m-1.5" alt="" />
          )}
        </div>
        <span className="text-xs break-words min-w-0 flex-1">
          {t("gifts.received.title", {
            name: profile?.username ?? `#${gift.from}`,
          })}
        </span>
        <Button
          className="h-10 w-10 shrink-0"
          aria-label={t("gifts.received.claim")}
        >
          <img src={giftIcon} className="w-6 object-contain" alt="" />
        </Button>
      </div>
    </InteractionBubble>
  );
};
