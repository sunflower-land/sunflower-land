import type React from "react";
import { useContext, useState } from "react";
import { useSelector } from "@xstate/react";
import Decimal from "decimal.js-light";

import { Button } from "components/ui/Button";
import { Modal } from "components/ui/Modal";
import { RequirementLabel } from "components/ui/RequirementsLabel";
import { StackedPanelView } from "components/ui/StackedPanelView";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import {
  EGG_INCUBATION_COSTS,
  EGG_INCUBATION_TIMES,
} from "features/game/types/eggIncubation";
import { EGG_TIER_DETAILS } from "features/game/types/eggTierDetails";
import { EGG_TIERS, type EggTier } from "features/game/types/expeditionItems";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { getKeys } from "lib/object";
import { EGG_TIER_LABELS } from "./lib/eggTierLabels";
import { getStartRefusal, type TerrariumRoom } from "./lib/incubationRefusal";

const _inventory = (state: MachineState) => state.context.state.inventory;
const _coins = (state: MachineState) => state.context.state.coins;

interface Props {
  /** Already picked, when it was dragged here. */
  droppedEgg: EggTier | undefined;
  eggs: Record<EggTier, number>;
  room: TerrariumRoom;
  show: boolean;
  onStart: (tier: EggTier) => void;
  onClose: () => void;
}

/** Picks an Egg for the dome, and asks before it is started. */
export const TerrariumIncubateModal: React.FC<Props> = ({
  show,
  onClose,
  ...props
}) => {
  const { t } = useAppTranslation();
  return (
    <Modal show={show} onHide={onClose}>
      <CloseButtonPanel title={t("terrarium.incubate.title")} onClose={onClose}>
        <IncubateContent {...props} />
      </CloseButtonPanel>
    </Modal>
  );
};

const IncubateContent: React.FC<Omit<Props, "show" | "onClose">> = ({
  droppedEgg,
  onStart,
  ...props
}) => {
  const { gameService } = useContext(Context);
  const live = {
    eggs: props.eggs,
    room: props.room,
    inventory: useSelector(gameService, _inventory),
    coins: useSelector(gameService, _coins),
  };
  // Starting uses these up, so from then on the window keeps showing them as
  // they were until it has faded out.
  const [atStart, setAtStart] = useState<typeof live>();
  const { eggs, room, inventory, coins } = atStart ?? live;
  const { t } = useAppTranslation();
  const [tier, setTier] = useState(droppedEgg);

  const cost = tier && EGG_INCUBATION_COSTS[tier];
  const owned = (item: keyof typeof inventory) =>
    inventory[item] ?? new Decimal(0);
  const canPay =
    !!cost &&
    coins >= cost.coins &&
    getKeys(cost.items).every((item) => owned(item).gte(cost.items[item] ?? 0));
  const refusal = getStartRefusal(room);

  return (
    <StackedPanelView
      title={
        tier
          ? EGG_TIER_DETAILS[tier].translatedName
          : t("terrarium.incubate.pick")
      }
      titleIcon={tier && EGG_TIER_DETAILS[tier].image}
      selected={!!tier}
      options={EGG_TIERS.map((option) => ({
        id: option,
        image: EGG_TIER_DETAILS[option].image,
        count: new Decimal(eggs[option]),
        caption: t(EGG_TIER_LABELS[option]),
        selected: tier === option,
        disabled: eggs[option] <= 0,
        onClick: () => setTier(option),
      }))}
      panels={[
        tier &&
          cost && {
            id: "requirements",
            title: t("requirements"),
            content: (
              <>
                <div className="flex flex-wrap gap-2 px-1">
                  {getKeys(cost.items).map((item) => (
                    <RequirementLabel
                      key={item}
                      type="item"
                      item={item}
                      balance={owned(item)}
                      requirement={cost.items[item] ?? new Decimal(0)}
                    />
                  ))}
                  {cost.coins > 0 && (
                    <RequirementLabel
                      type="coins"
                      balance={coins}
                      requirement={cost.coins}
                    />
                  )}
                  <RequirementLabel
                    type="time"
                    waitSeconds={EGG_INCUBATION_TIMES[tier] / 1000}
                  />
                </div>
                <p className="text-xs p-1">
                  {t("terrarium.incubate.noCancel")}
                </p>
              </>
            ),
          },
      ]}
      errors={[
        refusal && t(`terrarium.incubate.${refusal}`),
        !!cost && !canPay && t("terrarium.incubate.missing"),
      ]}
      action={
        <Button
          disabled={!tier || !canPay || !!refusal}
          onClick={() => {
            if (!tier) return;
            setAtStart(live);
            onStart(tier);
          }}
        >
          {t("start")}
        </Button>
      }
    />
  );
};
