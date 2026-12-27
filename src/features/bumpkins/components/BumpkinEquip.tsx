import {
  BUMPKIN_ITEM_PART,
  type BumpkinItem,
  type BumpkinPart,
} from "features/game/types/bumpkin";
import React, { useContext, useState } from "react";
import { DynamicNFT } from "./DynamicNFT";
import { NPCIcon } from "features/island/bumpkin/components/NPC";
import { OuterPanel, InnerPanel } from "components/ui/Panel";
import { Button } from "components/ui/Button";
import { SquareIcon } from "components/ui/SquareIcon";
import { BumpkinPartGroup } from "./BumpkinPartGroup";
import { SUNNYSIDE } from "assets/sunnyside";
import { getKeys } from "lib/object";

import lightning from "assets/icons/lightning.png";

import { Label } from "components/ui/Label";
import classNames from "classnames";
import isEqual from "lodash.isequal";
import {
  BUMPKIN_ITEM_BUFF_LABELS,
  SPECIAL_ITEM_LABELS,
} from "features/game/types/bumpkinItemBuffs";
import type { BumpkinParts } from "lib/utils/tokenUriBuilder";
import { availableWardrobe } from "features/game/events/landExpansion/equip";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import {
  pixelBlueBorderStyle,
  pixelGrayBorderStyle,
  pixelVibrantBorderStyle,
} from "features/game/lib/style";
import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import type { MachineState } from "features/game/lib/gameMachine";
import { Context } from "features/game/GameProvider";
import { useSelector } from "@xstate/react";
import { getWearableImage } from "features/game/lib/getWearableImage";
import { ConfirmationModal } from "components/ui/ConfirmationModal";
import { playActionSound } from "lib/utils/actionSounds";

const REQUIRED: BumpkinPart[] = ["background", "body", "hair", "shoes", "tool"];

const REQUIRED_BUT_INCOMPATIBLE: BumpkinPart[][] = [
  ["shirt", "pants"],
  ["dress"],
];

/** Set true to show eyes/mouth category tiles in the optional row (domain + autosave already support them). */
const SHOW_EYES_AND_MOUTH_IN_EQUIP_UI = false;

const NOTREQUIRED_ALL: BumpkinPart[] = [
  "hat",
  "beard",
  "necklace",
  "coat",
  "wings",
  "suit",
  "onesie",
  "secondaryTool",
  "aura",
  "eyes",
  "mouth",
];

const NOTREQUIRED: BumpkinPart[] = SHOW_EYES_AND_MOUTH_IN_EQUIP_UI
  ? NOTREQUIRED_ALL
  : NOTREQUIRED_ALL.filter((part) => part !== "eyes" && part !== "mouth");

interface Props {
  onEquip: (equipment: BumpkinParts, farmHandId?: string) => void;
  onSelect?: (farmHandId?: string) => void;
  equipment: BumpkinParts;
  farmHandId?: string;
}

const _game = (state: MachineState) => state.context.state;

export const BumpkinEquip: React.FC<Props> = ({
  equipment,
  onEquip,
  onSelect,
  farmHandId,
}) => {
  const { gameService } = useContext(Context);
  const [equipped, setEquipped] = useState(equipment);
  const [baseEquipment, setBaseEquipment] = useState(equipment);
  const [selectedBumpkinPart, setSelectedBumpkinPart] = useState(REQUIRED[0]);
  const [localFarmHandId, setLocalFarmHandId] = useState(farmHandId);
  const [showPromoteConfirm, setShowPromoteConfirm] = useState(false);

  const game = useSelector(gameService, _game);
  const farmHandIds = getKeys(game.farmHands.bumpkins).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  );
  const bumpkinIds = [undefined, ...farmHandIds];
  const selectedIndex = Math.max(0, bumpkinIds.indexOf(localFarmHandId));

  /**
   * Show available wardrobe and currently equipped items
   */
  const wardrobe = Object.values(baseEquipment ?? {}).reduce((acc, name) => {
    const available = availableWardrobe(game)[name] ?? 0;

    return {
      ...acc,
      [name]: available,
    };
  }, availableWardrobe(game));

  const equipPart = (name: BumpkinItem) => {
    const part = BUMPKIN_ITEM_PART[name];
    const outfit = {
      ...equipped,
      [part]: name,
    };

    if (part === "dress") {
      delete outfit.shirt;
      delete outfit.pants;
    }

    if (part === "shirt") {
      delete outfit.dress;
    }

    if (part === "pants") {
      delete outfit.dress;
    }

    setEquipped(outfit);
    playActionSound("equip");
  };

  const unequipPart = (name: BumpkinItem) => {
    if (REQUIRED.includes(BUMPKIN_ITEM_PART[name])) {
      return;
    }
    const part = BUMPKIN_ITEM_PART[name];
    const outfit = { ...equipped };

    delete outfit[part];

    setEquipped(outfit);
    playActionSound("pickup_item");
  };

  const finish = (equipment: BumpkinParts) => {
    onEquip(equipment, localFarmHandId);

    const state = gameService.getSnapshot().context.state;
    const appliedEquipment = localFarmHandId
      ? state.farmHands.bumpkins[localFarmHandId]?.equipped
      : state.bumpkin?.equipped;

    if (!isEqual(appliedEquipment, equipment)) return false;

    setBaseEquipment(equipment); // Reset dirty baseline only after the event applies
    playActionSound("equip");
    return true;
  };

  const isDirty = !isEqual(equipped, baseEquipment);

  const switchBumpkin = (index: number) => {
    if (index < 0 || index >= bumpkinIds.length) return;

    const nextId = bumpkinIds[index];
    const nextEquipment = nextId
      ? game.farmHands.bumpkins[nextId]?.equipped
      : game.bumpkin?.equipped;
    if (!nextEquipment) return;

    // Keep edits when moving through the wardrobe, just as the Save button does.
    if (isDirty && !finish(equipped)) return;
    setLocalFarmHandId(nextId);
    setEquipped(nextEquipment);
    setBaseEquipment(nextEquipment);
    onSelect?.(nextId);
  };

  const equippedItems = Object.values(baseEquipment);

  const { t } = useAppTranslation();
  const bumpkinName = (id?: string) =>
    id ? `${t("farmHand")} #${id}` : t("you");

  const sortedWardrobeNames = getKeys(wardrobe).sort((a, b) =>
    a.localeCompare(b),
  );
  const wardrobeSortedByBuff = sortedWardrobeNames
    .filter((name) => BUMPKIN_ITEM_BUFF_LABELS[name])
    .concat(
      sortedWardrobeNames.filter((name) => !BUMPKIN_ITEM_BUFF_LABELS[name]),
    );

  const filteredWardrobeNames = wardrobeSortedByBuff.filter(
    (name) => BUMPKIN_ITEM_PART[name] === selectedBumpkinPart,
  );

  const selectedBumpkinItem = equipped[selectedBumpkinPart];

  return (
    <div className="p-2">
      <div className="flex flex-col sm:flex-row flex-wrap justify-center gap-2">
        <div className="w-full sm:w-1/3 flex flex-col justify-center">
          <div className="flex items-center justify-between gap-1 mb-1">
            <Label type="default">{bumpkinName(localFarmHandId)}</Label>
            <span className="text-xs whitespace-nowrap">
              {`${selectedIndex + 1} / ${bumpkinIds.length}`}
            </span>
          </div>
          <div className="w-full relative rounded-xl overflow-hidden mr-2 mb-1">
            <DynamicNFT
              showBackground
              bumpkinParts={equipped}
              key={JSON.stringify(equipped)}
            />
            <div className="absolute w-8 h-8 bottom-10 right-4">
              <NPCIcon parts={equipped} key={JSON.stringify(equipped)} />
            </div>
          </div>
          {bumpkinIds.length > 1 && (
            <div className="flex gap-1 mb-1">
              <Button
                className="w-1/2 h-9"
                aria-label={`${t("equip")}: ${bumpkinName(bumpkinIds[selectedIndex - 1])}`}
                disabled={selectedIndex === 0}
                onClick={() => switchBumpkin(selectedIndex - 1)}
              >
                <img src={SUNNYSIDE.icons.arrow_left} className="h-5" alt="" />
              </Button>
              <Button
                className="w-1/2 h-9"
                aria-label={`${t("equip")}: ${bumpkinName(bumpkinIds[selectedIndex + 1])}`}
                disabled={selectedIndex === bumpkinIds.length - 1}
                onClick={() => switchBumpkin(selectedIndex + 1)}
              >
                <img src={SUNNYSIDE.icons.arrow_right} className="h-5" alt="" />
              </Button>
            </div>
          )}
          <Button disabled={!isDirty} onClick={() => finish(equipped)}>
            <div className="flex">{t("save")}</div>
          </Button>
          <Button
            disabled={!localFarmHandId}
            onClick={() => {
              setShowPromoteConfirm(true);
            }}
          >
            {t("setAsBumpkin")}
          </Button>
        </div>
        <div className="w-full sm:w-1/3 flex flex-col gap-2">
          <Label type="default">{t("required")}</Label>
          <BumpkinPartGroup
            bumpkinParts={REQUIRED}
            equipped={equipped}
            selected={selectedBumpkinPart}
            onSelect={(bumpkinPart) => setSelectedBumpkinPart(bumpkinPart)}
          />
          <Label type="default">{t("equip.chooseDressOrShirt&Pants")}</Label>
          <div className="flex divide-x-2 divide-white mb-2 w-full">
            {REQUIRED_BUT_INCOMPATIBLE.map((parts, index) => (
              <div
                key={parts.join(",")}
                className={classNames("md:w-1/2", {
                  "pl-2": index > 0,
                  "pr-2": index === 0,
                  "w-2/5 sm:w-2/3": index === 0,
                  "w-3/5 sm:w-1/3": index === 1,
                })}
              >
                <BumpkinPartGroup
                  bumpkinParts={parts}
                  equipped={equipped}
                  selected={selectedBumpkinPart}
                  onSelect={(bumpkinPart) =>
                    setSelectedBumpkinPart(bumpkinPart)
                  }
                  gridStyling={`grid ${index === 1 ? "grid-cols-3 sm:grid-cols-1 md:grid-cols-2" : "grid-cols-2"} gap-2`}
                />
              </div>
            ))}
          </div>
          <Label type="default">{t("optional")}</Label>
          <BumpkinPartGroup
            bumpkinParts={NOTREQUIRED}
            equipped={equipped}
            selected={selectedBumpkinPart}
            onSelect={(bumpkinPart) => setSelectedBumpkinPart(bumpkinPart)}
          />
        </div>

        <div className="flex-1 flex max-h-[300px] sm:max-h-[306px]">
          <OuterPanel className="w-full flex flex-col !pt-1 !pb-0 !px-1 min-h-[106px]">
            <div className="w-full pb-1">
              <Label type="default">{`${t(
                `equip.${selectedBumpkinPart}`,
              )}`}</Label>
            </div>
            <div className="flex-col flex-1 overflow-y-auto scrollable justify-center items-center">
              {filteredWardrobeNames.length === 0 ? (
                <div className="flex h-full justify-center items-center text-xs">
                  <p>{t("empty")}</p>
                </div>
              ) : (
                <div className="w-full grid grid-cols-5 sm:grid-cols-3 md:grid-cols-4 py-1 px-1 gap-2">
                  {filteredWardrobeNames.map((name) => {
                    const boostLabel =
                      BUMPKIN_ITEM_BUFF_LABELS[name] &&
                      !SPECIAL_ITEM_LABELS[name];

                    const specialItem = SPECIAL_ITEM_LABELS[name];

                    const buffLabel = boostLabel || specialItem;
                    const amountEquipped = wardrobe[name] ?? 0;

                    const unavailable =
                      !wardrobe[name] && !equippedItems.includes(name);

                    return (
                      <Popover key={name}>
                        <PopoverButton
                          as="div"
                          className="cursor-pointer w-full"
                          disabled={!unavailable}
                        >
                          <OuterPanel
                            className={classNames(
                              "w-full min-h-0 aspect-square relative !p-0 flex items-center justify-center",
                              {
                                "hover:img-highlight": !unavailable,
                                "img-highlight":
                                  selectedBumpkinItem === name && !unavailable,
                                "cursor-pointer":
                                  (!equippedItems.includes(name) ||
                                    !REQUIRED.includes(
                                      BUMPKIN_ITEM_PART[name],
                                    )) &&
                                  !unavailable,
                                "opacity-50": unavailable,
                              },
                            )}
                            onClick={() => {
                              if (unavailable) {
                                return;
                              }
                              // Already equipped
                              if (equippedItems.includes(name)) {
                                unequipPart(name);
                              } else {
                                equipPart(name);
                              }
                            }}
                          >
                            {equippedItems.includes(name) && (
                              <img
                                className="absolute h-4 -left-2 -top-2"
                                src={SUNNYSIDE.icons.confirm}
                              />
                            )}
                            {amountEquipped > 0 && (
                              <div
                                className="absolute -right-2 -bottom-2 bg-[#c0cbdc] text-[#181425] text-xs"
                                style={pixelGrayBorderStyle}
                              >
                                {amountEquipped}
                              </div>
                            )}
                            {!!buffLabel && (
                              <div
                                className={classNames(
                                  "absolute -right-2 -top-2",
                                  {
                                    "bg-[#b65389]": specialItem,
                                    "bg-[#1e6dd5]": boostLabel,
                                  },
                                )}
                                style={
                                  specialItem
                                    ? pixelVibrantBorderStyle
                                    : pixelBlueBorderStyle
                                }
                              >
                                <SquareIcon icon={lightning} width={4} />
                              </div>
                            )}
                            <img
                              src={getWearableImage(name)}
                              alt={name}
                              className="max-h-10 max-w-10 w-auto h-auto object-contain shrink-0"
                              style={{ imageRendering: "pixelated" }}
                            />
                          </OuterPanel>
                        </PopoverButton>
                        <PopoverPanel
                          anchor={{ to: "right end" }}
                          className="flex pointer-events-none"
                        >
                          <InnerPanel>
                            <p className="text-xxs">
                              {t("marketplace.itemInUse")}
                            </p>
                          </InnerPanel>
                        </PopoverPanel>
                      </Popover>
                    );
                  })}
                </div>
              )}
            </div>
            {(() => {
              const buffLabel = selectedBumpkinItem
                ? (BUMPKIN_ITEM_BUFF_LABELS[selectedBumpkinItem] ?? "")
                : "";

              return (
                selectedBumpkinItem && (
                  <InnerPanel
                    className="relative bottom-[-5px] left-[-9px] !px-2 !pb-1 z-10"
                    style={{ width: "calc(100% + 18px)" }}
                  >
                    <p className="text-xs flex-1">{selectedBumpkinItem}</p>
                    {buffLabel && (
                      <div className="flex flex-col gap-1 mt-1">
                        {buffLabel.map(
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
                      </div>
                    )}
                  </InnerPanel>
                )
              );
            })()}
          </OuterPanel>
        </div>
      </div>
      <ConfirmationModal
        show={showPromoteConfirm}
        onHide={() => setShowPromoteConfirm(false)}
        messages={[t("signup.createBumpkinConfirmation")]}
        onCancel={() => setShowPromoteConfirm(false)}
        onConfirm={() => {
          if (!localFarmHandId) return;

          gameService.send({ type: "farmhand.promoted", id: localFarmHandId });
          playActionSound("confirm");
          gameService.send({ type: "SAVE" });
          setLocalFarmHandId(undefined);
          onSelect?.(undefined);
          setShowPromoteConfirm(false);
        }}
        confirmButtonLabel={t("setAsBumpkin")}
      />
    </div>
  );
};
