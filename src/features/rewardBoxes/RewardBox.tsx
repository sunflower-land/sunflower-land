import React, { useContext, useState } from "react";
import { useSelector } from "@xstate/react";

import { Label } from "components/ui/Label";
import { Modal } from "components/ui/Modal";
import { Context } from "features/game/GameProvider";
import {
  type RewardBoxName,
  REWARD_BOXES,
  getRewardBoxRewards,
} from "features/game/types/rewardBoxes";
import { ITEM_DETAILS } from "features/game/types/images";
import type { MachineState } from "features/game/lib/gameMachine";
import { getKeys } from "lib/object";
import { useAppTranslation } from "lib/i18n/useAppTranslations";

import { OpeningCanvas } from "./openings/OpeningCanvas";
import { getBoxPrizes } from "./openings/getBoxPrizes";

const _inventory = (state: MachineState) => state.context.state.inventory;
const _rewardBoxes = (state: MachineState) => state.context.state.rewardBoxes;
const _canOpen = (state: MachineState) =>
  state.matches("playing") || state.matches("autosaving");

export const RewardBox: React.FC = () => {
  const { gameService } = useContext(Context);
  const inventory = useSelector(gameService, _inventory);
  const rewardBoxes = useSelector(gameService, _rewardBoxes);
  const canOpen = useSelector(gameService, _canOpen);

  const [collected, setCollected] = useState(0);

  const unOpenedBox = getKeys(REWARD_BOXES).find(
    (name) => !!inventory[name]?.gte(1),
  );

  const activeBox = getKeys(REWARD_BOXES).find(
    (name) => !!rewardBoxes?.[name]?.spunAt,
  );

  const box = activeBox || unOpenedBox;

  if (!canOpen) {
    return null;
  }

  return (
    <Modal show={!!box}>
      {box && (
        <OpeningBox
          // A fresh timeline for every box, including two of the same kind
          key={`${box}-${collected}`}
          name={box}
          onCollected={() => setCollected((count) => count + 1)}
        />
      )}
    </Modal>
  );
};

const OpeningBox: React.FC<{
  name: RewardBoxName;
  onCollected: () => void;
}> = ({ name, onCollected }) => {
  const { gameService, showAnimations } = useContext(Context);
  const { t } = useAppTranslation();

  const rewardBox = useSelector(
    gameService,
    (state) => state.context.state.rewardBoxes?.[name],
  );
  const [isRevealed, setIsRevealed] = useState(false);

  // Everything the box can contain. Picked once so a save can't reshuffle them.
  const [pool] = useState(() => {
    const { state } = gameService.getSnapshot().context;
    const images = getRewardBoxRewards({ name, game: state }).flatMap(
      (reward) => getBoxPrizes(reward, t).map(({ image }) => image),
    );
    return [...new Set(images)];
  });

  const isOpened = !!rewardBox?.spunAt;
  const prizes = rewardBox?.reward && getBoxPrizes(rewardBox.reward, t);

  const open = () => {
    // Read the latest state: a second tap must not spend a second box.
    const { state } = gameService.getSnapshot().context;
    if (state.rewardBoxes?.[name]?.spunAt) return;

    gameService.send({ type: "rewardBox.opened", name });
    gameService.send({ type: "SAVE" });
  };

  const collect = () => {
    const { state } = gameService.getSnapshot().context;
    if (!state.rewardBoxes?.[name]?.reward) return;

    gameService.send({ type: "rewardBox.acknowledged", name });
    gameService.send({ type: "SAVE" });
    onCollected();
  };

  return (
    <div
      className="flex flex-col items-center cursor-pointer select-none"
      onClick={() => {
        if (isRevealed) collect();
        else if (!isOpened) open();
      }}
    >
      <OpeningCanvas
        box={ITEM_DETAILS[name].image}
        pool={pool}
        prizes={prizes?.map(({ image }) => image)}
        isOpened={isOpened}
        isStill={!showAnimations}
        onRevealed={() => setIsRevealed(true)}
      />
      {/* Fixed height so the prize doesn't move when its name appears */}
      <div className="min-h-16 flex flex-col items-center gap-2">
        {!isOpened && <Label type="warning">{t("rewardBox.tapToOpen")}</Label>}
        {isRevealed &&
          prizes?.map(({ label }) => (
            <Label
              key={label}
              type="warning"
              className={showAnimations ? "animate-bump" : undefined}
            >
              {label}
            </Label>
          ))}
        {isRevealed && (
          <span className="text-xs text-white">
            {t("rewardBox.tapToCollect")}
          </span>
        )}
      </div>
    </div>
  );
};
