import React, { useContext, useState } from "react";
import classNames from "classnames";

import { Label, type LabelType } from "components/ui/Label";
import { Context } from "features/game/GameProvider";
import type { InventoryItemName } from "features/game/types/game";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { playActionSound } from "lib/utils/actionSounds";

import vipIcon from "assets/icons/vip.webp";

import { OpeningCanvas } from "./openings/OpeningCanvas";
import type { BoxPrize } from "./openings/getBoxPrizes";
import type { OpeningScene } from "./openings/stage";

interface Props {
  title?: string;
  titleType?: LabelType;
  image: string;
  /** Pictures of what the box can contain, to load ahead of the prize. */
  pool: string[];
  /** Undefined until the server has said what was won. */
  prizes?: BoxPrize[];
  vipGiftItem?: InventoryItemName;
  isOpened: boolean;
  /** How it opens. Bursts apart unless told otherwise. */
  scene?: OpeningScene;
  /** Leave out when the box opens by itself. */
  onOpen?: () => void;
  /** The prize has been named and can be collected. */
  onRevealed?: () => void;
  onCollect: () => void;
}

/** A box on screen: opens, names what was inside, then a tap collects it. */
export const BoxOpening: React.FC<Props> = ({
  title,
  titleType = "vibrant",
  image,
  pool,
  prizes,
  vipGiftItem,
  isOpened,
  scene,
  onOpen,
  onRevealed,
  onCollect,
}) => {
  const { showAnimations } = useContext(Context);
  const { t } = useAppTranslation();
  const [isRevealed, setIsRevealed] = useState(false);
  const isLongList = (prizes?.length ?? 0) > 6;

  return (
    <>
      {/* On top of the modal's own backdrop. There is no panel behind the
          prize, so it gets lost against clouds and sand without this. */}
      <div className="fixed inset-0 bg-black/60 pointer-events-none" />
      <div
        className="relative flex flex-col items-center cursor-pointer select-none"
        onClick={() => {
          if (isRevealed) onCollect();
          else if (!isOpened) onOpen?.();
        }}
      >
        {title && <Label type={titleType}>{title}</Label>}
        <OpeningCanvas
          box={image}
          pool={pool}
          prizes={prizes?.map(({ image }) => image)}
          isOpened={isOpened}
          isStill={!showAnimations}
          scene={scene}
          onRevealed={() => {
            setIsRevealed(true);
            onRevealed?.();
            // With animations off the reveal lands with the open sound.
            if (showAnimations) playActionSound("claim_reward");
          }}
        />
        {/* Fixed height so the prize doesn't move when its name appears */}
        <div className="min-h-16 flex flex-col items-center gap-2">
          {!isOpened && onOpen && (
            <Label type="warning">{t("rewardBox.tapToOpen")}</Label>
          )}
          {isRevealed && (
            <>
              <div
                className={classNames("grid gap-x-3 gap-y-2", {
                  "grid-cols-2": isLongList,
                })}
              >
                {prizes?.map(({ image, label, item }, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <img
                      src={image}
                      alt=""
                      className="w-8 h-8 object-contain shrink-0"
                    />
                    <span
                      className={classNames(
                        "map-text",
                        isLongList
                          ? "text-xs sm:text-sm"
                          : "text-sm sm:text-base",
                      )}
                    >
                      {label}
                    </span>
                    {item && item === vipGiftItem && (
                      <img src={vipIcon} alt="" className="w-5 shrink-0" />
                    )}
                  </div>
                ))}
              </div>
              <span className="map-text text-xs sm:text-sm">
                {t("rewardBox.tapToCollect")}
              </span>
            </>
          )}
        </div>
      </div>
    </>
  );
};
