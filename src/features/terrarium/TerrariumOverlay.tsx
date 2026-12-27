import { useEffect, useEffectEvent } from "react";
import type React from "react";

import { useCountOpenModal } from "components/ui/openModals";
import { nextSceneKey } from "features/farmEngine/core/engineHost";
import { playOnOverlay } from "features/farmEngine/eventBanners/bannerOverlay";
import { useSound } from "lib/utils/hooks/useSound";
import { MOCK_CAPACITY, MOCK_DRAGONLINGS } from "./lib/mockTerrarium";
import { TerrariumScene } from "./TerrariumScene";

interface Props {
  onClose: () => void;
}

/**
 * Shows the Terrarium's Phaser popup for as long as this is mounted. It draws
 * nothing itself; to the rest of the app it is an open modal like any other,
 * so the farm behind it stops listening and slows down.
 */
export const TerrariumOverlay: React.FC<Props> = ({ onClose }) => {
  const openSound = useSound("open");
  const closeSound = useSound("close");
  useCountOpenModal(true);

  const onOpen = useEffectEvent(() => openSound.play());
  const onClosing = useEffectEvent(() => closeSound.play());
  const onClosed = useEffectEvent(onClose);

  useEffect(() => {
    const scene = new TerrariumScene(nextSceneKey("terrarium"), {
      dragonlings: MOCK_DRAGONLINGS.filter(
        ({ status }) => status === "hatched",
      ).sort((a, b) => (a.hatchedAt ?? 0) - (b.hatchedAt ?? 0)),
      used: MOCK_DRAGONLINGS.length,
      capacity: MOCK_CAPACITY,
      onClosing: () => onClosing(),
      onClosed: () => onClosed(),
    });
    const takeOff = playOnOverlay(scene);
    onOpen();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") scene.close();
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      takeOff();
    };
  }, []);

  return null;
};
