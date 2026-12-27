import React, {
  useContext,
  useEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import { useSelector } from "@xstate/react";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import type { InventoryItemName } from "features/game/types/game";
import type { GameBridge } from "features/farmEngine/bridge/GameBridge";
import {
  getTranslatedItemName,
  ITEM_DETAILS,
} from "features/game/types/images";
import {
  BEETLE_FEEDING_XP,
  type BeetleName,
} from "features/game/types/beetles";
import { getKeys } from "lib/object";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { Modal } from "components/ui/Modal";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { ConfirmationModal } from "components/ui/ConfirmationModal";
import { Box } from "components/ui/Box";
import { Label } from "components/ui/Label";

const _inventory = (state: MachineState) => state.context.state.inventory;

export const BeetleFeedingPicker: React.FC<{
  bridge: GameBridge;
  show: boolean;
}> = ({ bridge, show }) => {
  const { gameService, shortcutItem, removeShortcut } = useContext(Context);
  const { t } = useAppTranslation();
  const inventory = useSelector(gameService, _inventory);
  const previousSelection = useRef<InventoryItemName | undefined>(undefined);
  const pending = useSyncExternalStore(
    (listener) => bridge.beetleBatch.subscribe(listener),
    () => bridge.beetleBatch.get(),
  );

  useEffect(() => {
    const restoreHand = (beetle: BeetleName) => {
      const previous = previousSelection.current;
      previousSelection.current = undefined;
      if (bridge.ui.get().selectedItem !== beetle) return;
      if (previous) shortcutItem(previous);
      else removeShortcut(beetle);
    };

    let selected = bridge.animalBeetle.get();
    const unsubscribeMode = bridge.animalBeetle.subscribe((next) => {
      if (!next && selected) restoreHand(selected);
      selected = next;
    });
    const unsubscribeSale = bridge.animalDeal.subscribe((sale) => {
      if (sale) bridge.animalBeetle.set(undefined);
    });
    return () => {
      unsubscribeMode();
      unsubscribeSale();
      if (selected) restoreHand(selected);
      bridge.animalBeetle.set(undefined);
      bridge.beetleBatch.set(undefined);
      if (bridge.animalHouseModal.get() === "beetlePicker") {
        bridge.animalHouseModal.set(null);
      }
    };
  }, [bridge, shortcutItem, removeShortcut]);

  const closePicker = () => {
    bridge.animalBeetle.set(undefined);
    bridge.animalHouseModal.set(null);
  };
  const cancelBatch = () => bridge.beetleBatch.set(undefined);
  const messageKey =
    pending?.levels === 0
      ? "animals.beetleMode.maxLevel"
      : pending?.cycles
        ? "animals.beetleMode.mixedLevel"
        : "animals.beetleMode.multiLevel";

  return (
    <>
      <Modal show={show} onHide={closePicker}>
        <CloseButtonPanel onClose={closePicker}>
          <div className="flex flex-col gap-1 p-1">
            <Label type="default" icon={ITEM_DETAILS["Green Beetle"].image}>
              {t("animals.beetleMode")}
            </Label>
            <p className="text-xs mb-1">
              {t("animals.beetleMode.description")}
            </p>
            <div className="flex flex-wrap">
              {getKeys(BEETLE_FEEDING_XP).map((name) => {
                const disabled = !inventory[name]?.gte(1);
                return (
                  <div key={name} className="flex flex-col items-center">
                    <button
                      type="button"
                      className="cursor-pointer disabled:cursor-default"
                      aria-label={getTranslatedItemName(name)}
                      disabled={disabled}
                      onClick={() => {
                        if (!bridge.animalBeetle.get()) {
                          previousSelection.current =
                            bridge.ui.get().selectedItem;
                        }
                        bridge.animalBeetle.set(name);
                        shortcutItem(name);
                        bridge.animalHouseModal.set(null);
                      }}
                    >
                      <Box
                        image={ITEM_DETAILS[name].image}
                        count={inventory[name]}
                        disabled={disabled}
                      />
                    </button>
                    <span className="text-xxs">
                      {t("animals.beetleMode.xpValue", {
                        xp: BEETLE_FEEDING_XP[name],
                      })}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </CloseButtonPanel>
      </Modal>
      <ConfirmationModal
        show={!!pending}
        onHide={cancelBatch}
        onCancel={cancelBatch}
        confirmButtonLabel={t("confirm")}
        messages={[
          t(messageKey, {
            animal: pending ? getTranslatedItemName(pending.animal) : "",
            levels: pending?.levels ?? 0,
            cycles: pending?.cycles ?? 0,
          }),
        ]}
        onConfirm={() => {
          cancelBatch();
          pending?.confirm();
        }}
      />
    </>
  );
};
