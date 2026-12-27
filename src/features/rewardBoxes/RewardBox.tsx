import React, { useContext, useEffect, useState } from "react";
import { useSelector } from "@xstate/react";

import { Modal } from "components/ui/Modal";
import { Context } from "features/game/GameProvider";
import {
  type RewardBoxName,
  REWARD_BOXES,
  getRewardBoxRewards,
} from "features/game/types/rewardBoxes";
import { ITEM_DETAILS } from "features/game/types/images";
import type {
  MachineInterpreter,
  MachineState,
} from "features/game/lib/gameMachine";
import { getKeys } from "lib/object";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { playActionSound } from "lib/utils/actionSounds";

import { BoxOpening } from "./BoxOpening";
import { getBoxPrizes } from "./openings/getBoxPrizes";
import {
  type DailyRewardOpening,
  setDailyRewardOpening,
  useDailyRewardOpening,
} from "./dailyRewardOpening";

/** Long enough to see which box it is before it bursts. */
const DAILY_REWARD_PAUSE_MS = 400;

const _inventory = (state: MachineState) => state.context.state.inventory;
const _rewardBoxes = (state: MachineState) => state.context.state.rewardBoxes;
const _canOpen = (state: MachineState) =>
  state.matches("playing") || state.matches("autosaving");

const openBox = (gameService: MachineInterpreter, name: RewardBoxName) => {
  // Read the latest state: a second tap must not spend a second box.
  const { state } = gameService.getSnapshot().context;
  if (state.rewardBoxes?.[name]?.spunAt) return false;

  gameService.send({ type: "rewardBox.opened", name });
  gameService.send({ type: "SAVE" });
  return true;
};

const collectBox = (gameService: MachineInterpreter, name: RewardBoxName) => {
  const { state } = gameService.getSnapshot().context;
  if (!state.rewardBoxes?.[name]?.reward) return false;

  gameService.send({ type: "rewardBox.acknowledged", name });
  gameService.send({ type: "SAVE" });
  return true;
};

/** The reward waiting in a box, and pictures of everything it can contain. */
const useBoxPrizes = (name?: RewardBoxName) => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();

  const rewardBox = useSelector(gameService, (state) =>
    name ? state.context.state.rewardBoxes?.[name] : undefined,
  );

  // Picked once so a save can't reshuffle them.
  const [pool] = useState(() => {
    if (!name) return [];

    const { state } = gameService.getSnapshot().context;
    const images = getRewardBoxRewards({ name, game: state }).flatMap(
      (reward) => getBoxPrizes(reward, t).map(({ image }) => image),
    );
    return [...new Set(images)];
  });

  return {
    pool,
    isOpened: !!rewardBox?.spunAt,
    prizes: rewardBox?.reward && getBoxPrizes(rewardBox.reward, t),
  };
};

export const RewardBox: React.FC = () => {
  const { gameService } = useContext(Context);
  const inventory = useSelector(gameService, _inventory);
  const rewardBoxes = useSelector(gameService, _rewardBoxes);
  const canOpen = useSelector(gameService, _canOpen);
  const dailyReward = useDailyRewardOpening();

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
    <Modal show={!!dailyReward || !!box}>
      {dailyReward ? (
        <DailyRewardBox {...dailyReward} />
      ) : (
        box && (
          <InventoryBox
            // A fresh timeline for every box, including two of the same kind
            key={`${box}-${collected}`}
            name={box}
            onCollected={() => setCollected((count) => count + 1)}
          />
        )
      )}
    </Modal>
  );
};

const InventoryBox: React.FC<{
  name: RewardBoxName;
  onCollected: () => void;
}> = ({ name, onCollected }) => {
  const { gameService } = useContext(Context);

  return (
    <BoxOpening
      {...useBoxPrizes(name)}
      image={ITEM_DETAILS[name].image}
      onOpen={() => {
        if (openBox(gameService, name)) playActionSound("chest_open");
      }}
      onCollect={() => {
        if (collectBox(gameService, name)) {
          playActionSound("pickup_item");
          onCollected();
        }
      }}
    />
  );
};

/**
 * Everything in today's reward, in one box. If the reward includes a reward
 * box, that is the box on screen and what it held is shown with the rest.
 */
const DailyRewardBox: React.FC<DailyRewardOpening> = ({
  image,
  contents,
  vipGiftItem,
}) => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();
  const [isOpened, setIsOpened] = useState(false);

  const [box] = useState(() => {
    const { inventory, rewardBoxes } = gameService.getSnapshot().context.state;

    return getKeys(REWARD_BOXES).find(
      (name) =>
        !!contents.items?.[name] &&
        (!!inventory[name]?.gte(1) || !!rewardBoxes?.[name]?.spunAt),
    );
  });
  const { pool, prizes: boxPrizes } = useBoxPrizes(box);

  useEffect(() => {
    // Ask for the prize straight away, so the pause hides some of the save.
    if (box) openBox(gameService, box);

    const timeout = setTimeout(() => {
      setIsOpened(true);
      playActionSound("chest_open");
    }, DAILY_REWARD_PAUSE_MS);
    return () => clearTimeout(timeout);
  }, [box, gameService]);

  const otherPrizes = getBoxPrizes(contents, t).filter(
    ({ item }) => !box || item !== box,
  );
  const isKnown = !box || !!boxPrizes;

  return (
    <BoxOpening
      title={t("dailyReward.title")}
      image={box ? ITEM_DETAILS[box].image : image}
      pool={[...pool, ...otherPrizes.map(({ image }) => image)]}
      prizes={isKnown ? [...(boxPrizes ?? []), ...otherPrizes] : undefined}
      vipGiftItem={vipGiftItem}
      isOpened={isOpened}
      onCollect={() => {
        if (box) collectBox(gameService, box);
        playActionSound("pickup_item");
        setDailyRewardOpening(undefined);
      }}
    />
  );
};
