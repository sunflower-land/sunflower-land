import type React from "react";
import { useState } from "react";
import Decimal from "decimal.js-light";

import { SUNNYSIDE } from "assets/sunnyside";
import { Box } from "components/ui/Box";
import { Button } from "components/ui/Button";
import { ConfirmationModal } from "components/ui/ConfirmationModal";
import { Label } from "components/ui/Label";
import { Modal } from "components/ui/Modal";
import { InnerPanel } from "components/ui/Panel";
import { ResizableBar } from "components/ui/ProgressBar";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { PIXEL_SCALE } from "features/game/lib/constants";
import type { HatchedDragonling } from "features/game/types/dragonlings";
import { EGG_TIER_DETAILS } from "features/game/types/eggTierDetails";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import type { Dragged } from "./lib/dropRefusal";
import { EGG_TIER_LABELS } from "./lib/eggTierLabels";
import {
  getDragonlingArt,
  getMockMaxEggs,
  getMockProgress,
  getMockResult,
  type MockTerrarium,
} from "./lib/mockTerrarium";

export type TerrariumDrop = {
  dragged: Dragged;
  receiver: HatchedDragonling;
};

interface Props {
  drop: TerrariumDrop | undefined;
  terrarium: MockTerrarium;
  show: boolean;
  onConfirm: (drop: TerrariumDrop, amount: number) => void;
  onClose: () => void;
}

/** Asks before anything dropped on a Dragonling is used up. */
export const TerrariumDropModal: React.FC<Props> = ({
  drop,
  show,
  onClose,
  ...props
}) => (
  <Modal show={show && !!drop} onHide={onClose}>
    {drop && <DropContent drop={drop} onClose={onClose} {...props} />}
  </Modal>
);

const DropContent: React.FC<
  Omit<Props, "drop" | "show"> & { drop: TerrariumDrop }
> = ({ drop, terrarium, onConfirm, onClose }) => {
  const { t } = useAppTranslation();
  const [amount, setAmount] = useState(1);
  const [showWarning, setShowWarning] = useState(false);

  const { dragged, receiver } = drop;
  const isEgg = dragged.type === "egg";
  const tier = isEgg ? dragged.tier : dragged.dragonling.eggTier;
  const isLegendary = tier === "Legendary Dragon Egg";
  const image = isEgg
    ? EGG_TIER_DETAILS[tier].image
    : getDragonlingArt(dragged.dragonling);

  const confirm = () => {
    setShowWarning(false);
    onConfirm(drop, amount);
  };

  return (
    <>
      <CloseButtonPanel
        title={
          isEgg
            ? t("terrarium.feed.title", { name: receiver.name })
            : t("terrarium.merge.title")
        }
        onClose={onClose}
      >
        {isEgg ? (
          <EggAmount
            image={image}
            tierLabel={t(EGG_TIER_LABELS[tier])}
            amount={amount}
            max={getMockMaxEggs(terrarium, tier, receiver)}
            setAmount={setAmount}
          />
        ) : (
          <MergePair donor={dragged.dragonling} receiver={receiver} />
        )}

        <InnerPanel className="mb-1">
          <div className="p-1 flex items-center justify-between">
            <LevelProgress dragonling={receiver} />
            <img
              src={SUNNYSIDE.icons.chevron_right}
              style={{ width: `${PIXEL_SCALE * 6}px` }}
            />
            <LevelProgress
              dragonling={getMockResult(dragged, receiver, amount)}
            />
          </div>
        </InnerPanel>

        <div className="flex space-x-1">
          <Button onClick={onClose}>{t("cancel")}</Button>
          <Button
            onClick={() => (isLegendary ? setShowWarning(true) : confirm())}
          >
            {isEgg ? t("feed") : t("terrarium.merge")}
          </Button>
        </div>
      </CloseButtonPanel>

      <ConfirmationModal
        show={showWarning}
        onHide={() => setShowWarning(false)}
        icon={image}
        imageStyle={{
          width: `${PIXEL_SCALE * (isEgg ? 8 : 28)}px`,
          marginBottom: `${PIXEL_SCALE * 3}px`,
        }}
        messages={[
          isEgg
            ? t("terrarium.legendary.egg", { amount })
            : t("terrarium.legendary.dragonling", {
                donor: dragged.dragonling.name,
              }),
          t("are.you.sure"),
        ]}
        onCancel={() => setShowWarning(false)}
        onConfirm={confirm}
        confirmButtonLabel={t("terrarium.legendary.confirm")}
      />
    </>
  );
};

const EggAmount: React.FC<{
  image: string;
  tierLabel: string;
  amount: number;
  max: number;
  setAmount: React.Dispatch<React.SetStateAction<number>>;
}> = ({ image, tierLabel, amount, max, setAmount }) => (
  <InnerPanel className="mb-1">
    <div className="p-1 flex items-center justify-between">
      <div className="flex items-center">
        <Box image={image} count={new Decimal(amount)} />
        <Label type="default" className="ml-1">
          {tierLabel}
        </Label>
      </div>
      <div className="flex items-center">
        <Button
          className="w-10 h-10"
          disabled={amount <= 1}
          longPress
          longPressInterval={50}
          onClick={() => setAmount((prev) => Math.max(prev - 1, 1))}
        >
          <img
            src={SUNNYSIDE.icons.minus}
            style={{ width: `${PIXEL_SCALE * 8}px` }}
          />
        </Button>
        <span className="text-sm text-center w-14">{`${amount}/${max}`}</span>
        <Button
          className="w-10 h-10"
          disabled={amount >= max}
          longPress
          longPressInterval={50}
          onClick={() => setAmount((prev) => Math.min(prev + 1, max))}
        >
          <img
            src={SUNNYSIDE.icons.plus}
            style={{ width: `${PIXEL_SCALE * 8}px` }}
          />
        </Button>
      </div>
    </div>
  </InnerPanel>
);

const MergePair: React.FC<{
  donor: HatchedDragonling;
  receiver: HatchedDragonling;
}> = ({ donor, receiver }) => {
  const { t } = useAppTranslation();
  return (
    <InnerPanel className="mb-1">
      <div className="p-1 flex items-start justify-around">
        <DragonlingCard dragonling={donor}>
          <Label type="danger">{t("terrarium.merge.donor")}</Label>
        </DragonlingCard>
        <img
          src={SUNNYSIDE.icons.chevron_right}
          className="self-center"
          style={{ width: `${PIXEL_SCALE * 6}px` }}
        />
        <DragonlingCard dragonling={receiver}>
          <Label type="success">{t("terrarium.merge.receiver")}</Label>
        </DragonlingCard>
      </div>
      <p className="text-xs p-1">
        {t("terrarium.merge.description", {
          donor: donor.name,
          name: receiver.name,
        })}
      </p>
    </InnerPanel>
  );
};

const DragonlingCard: React.FC<
  React.PropsWithChildren<{ dragonling: HatchedDragonling }>
> = ({ dragonling, children }) => {
  const { t } = useAppTranslation();
  return (
    <div className="flex flex-col items-center text-center">
      {children}
      <Box image={getDragonlingArt(dragonling)} />
      <span className="text-xs">{dragonling.name}</span>
      <span className="text-xxs">{t(EGG_TIER_LABELS[dragonling.eggTier])}</span>
    </div>
  );
};

const LevelProgress: React.FC<{ dragonling: HatchedDragonling }> = ({
  dragonling,
}) => {
  const { t } = useAppTranslation();
  const { level, xp, needed } = getMockProgress(dragonling);
  return (
    <div className="flex flex-col items-center">
      <span className="text-xs mb-1">{t("level.number", { level })}</span>
      <ResizableBar
        percentage={(xp / needed) * 100}
        type="progress"
        outerDimensions={{ width: 40, height: 7 }}
      />
      <span className="text-xxs">
        {t("terrarium.progress", { xp, needed })}
      </span>
    </div>
  );
};
