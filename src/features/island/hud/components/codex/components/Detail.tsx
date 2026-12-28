import React, { useLayoutEffect } from "react";
import { SUNNYSIDE } from "assets/sunnyside";
import { PIXEL_SCALE } from "features/game/lib/constants";
import type { GameState, InventoryItemName } from "features/game/types/game";

import { getOpenSeaLink } from "../lib/utils";
import { KNOWN_IDS } from "features/game/types";
import { ITEM_DETAILS } from "features/game/types/images";
import { Label } from "components/ui/Label";
import classNames from "classnames";
import { COLLECTIBLE_BUFF_LABELS } from "features/game/types/collectibleItemBuffs";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { InnerPanel, OuterPanel } from "components/ui/Panel";
import { CHAPTER_FISH } from "features/game/types/fishing";
import { useSound } from "lib/utils/hooks/useSound";
/**
 * Base Layout for Collectible Item Details Page in Codex
 * It can be extended by passing in addition children components
 */
type Props = {
  name: InventoryItemName;
  caught: boolean;
  /**
   * These labels will be rendered on the right side of the page along with any associated boost labels
   */
  additionalLabels?: React.ReactNode;
  children?: React.ReactNode;
  onBack: () => void;
  state: GameState;
};
export const Detail: React.FC<Props> = ({
  name,
  caught,
  onBack,
  additionalLabels,
  children,
  state,
}) => {
  const { t } = useAppTranslation();
  const button = useSound("button");
  const {
    image,
    description,
    howToGetItem = [],
    itemType,
    isPermanent,
  } = ITEM_DETAILS[name];
  const [imageWidth, setImageWidth] = React.useState<number>(0);

  useLayoutEffect(() => {
    const image = new Image();

    image.onload = function () {
      const trueWidth = image.width;
      const scaledWidth = trueWidth * PIXEL_SCALE;

      setImageWidth(scaledWidth);
    };

    image.src = ITEM_DETAILS[name].image;
  }, []);

  const buff = COLLECTIBLE_BUFF_LABELS[name]?.(state);

  const isChapterFish = name in CHAPTER_FISH;

  return (
    <>
      <InnerPanel className="p-2 relative mb-1">
        <div className="flex mb-2">
          <div
            className="flex items-start"
            style={{
              width: `${PIXEL_SCALE * 11}px`,
              height: `${PIXEL_SCALE * 11}px`,
            }}
          >
            <img
              src={SUNNYSIDE.icons.arrow_left}
              className="cursor-pointer flex-none"
              onClick={() => {
                button.play();
                onBack();
              }}
              style={{
                width: `${PIXEL_SCALE * 11}px`,
              }}
            />
          </div>
          <div className="flex-1 flex justify-center">
            <h2 className="text-center">{name}</h2>
          </div>
          <div
            className="flex-none"
            style={{
              width: `${PIXEL_SCALE * 11}px`,
            }}
          />
        </div>

        <div className="flex flex-col space-y-2">
          <div className="flex gap-1">
            <OuterPanel className="rounded-md overflow-hidden shadow-md mr-2 flex justify-center items-center h-fit">
              <img
                src={image}
                alt={name}
                className={classNames({ "brightness-0": !caught })}
                style={{
                  width: `${imageWidth}px`,
                }}
              />
            </OuterPanel>
            <div className="flex flex-1 content-start flex-col gap-1 gap-x-2 sm:flex-row sm:flex-wrap p-1">
              {additionalLabels}
              <div className="flex flex-row flex-wrap gap-y-1 gap-x-2.5 mr-9">
                {/* Boost labels to go below */}
                {!!buff &&
                  buff.map(
                    (
                      {
                        labelType,
                        boostTypeIcon,
                        boostedItemIcon,
                        shortDescription,
                      },
                      index,
                    ) => (
                      <Label
                        key={index}
                        type={labelType}
                        icon={boostTypeIcon}
                        secondaryIcon={boostedItemIcon}
                      >
                        {shortDescription}
                      </Label>
                    ),
                  )}
                {!!itemType && (
                  <Label type="default" className="capitalize">
                    {itemType}
                  </Label>
                )}

                {(isPermanent || isChapterFish) &&
                  (isPermanent ? (
                    <Label type="vibrant" className="capitalize">
                      {t("permanent")}
                    </Label>
                  ) : (
                    <Label
                      type="info"
                      icon={SUNNYSIDE.icons.stopwatch}
                      className="capitalize"
                    >
                      {t("chapter")}
                    </Label>
                  ))}
              </div>
            </div>
          </div>
        </div>
      </InnerPanel>
      <InnerPanel>
        <div className="p-1">
          <p className="text-xs">{description}</p>
          <div className="border-b-[1px] border-brown-600 mt-3" />
          {howToGetItem.length > 0 && (
            <div className="flex flex-col mt-2">
              <h3 className="text-sm mb-2">{t("detail.how.item")}</h3>
              <ul className="text-xxs space-y-1">
                {howToGetItem.map((text, index) => (
                  <li className="flex" key={`how-to-obtain-${index}`}>
                    <div className="mr-1">{"-"}</div>
                    <span>{text}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Additional Information */}
          {children}
          <div className="flex items-center text-xxs mt-1">
            <span>
              {t("detail.view.item")}{" "}
              <a
                href={getOpenSeaLink(KNOWN_IDS[name], "collectible")}
                className="underline text-xxs pb-1 pt-0.5 hover:text-blue-500"
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("opensea")}
              </a>
            </span>
          </div>
        </div>
      </InnerPanel>
    </>
  );
};
