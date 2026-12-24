import React from "react";
import giftIcon from "assets/icons/gift.png";
import { Label } from "components/ui/Label";
import { RoundButton } from "components/ui/RoundButton";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useGifts } from "../hooks/useGifts";
import { useSound } from "lib/utils/hooks/useSound";

type Props = {
  setShowFeed: (showFeed: boolean) => void;
};

/**
 * Sits above the chat button while a gift is waiting to be opened. Opens the
 * feed, where waiting gifts are pinned at the top.
 */
export const GiftWaitingButton: React.FC<Props> = ({ setShowFeed }) => {
  const { t } = useAppTranslation();
  const { gifts, isVisiting } = useGifts();
  const button = useSound("button");
  const waiting = gifts?.received.length ?? 0;

  // A gift is claimed into your own farm, so not while visiting
  if (waiting === 0 || isVisiting) return null;

  return (
    <RoundButton
      onClick={(e) => {
        e.stopPropagation();
        button.play();
        setShowFeed(true);
      }}
    >
      <img
        src={giftIcon}
        alt={t("gifts.received.label")}
        style={{ width: `${PIXEL_SCALE * 12}px` }}
        className="top-1/2 left-1/2 absolute -translate-x-1/2 -translate-y-1/2"
      />
      <div className="absolute -top-[3px] -right-[3px]">
        <Label type="info" className="px-0.5 text-xxs">
          {waiting}
        </Label>
      </div>
    </RoundButton>
  );
};
