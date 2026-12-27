import React, { useEffect, useRef, useState } from "react";

import nyonStatue from "assets/sfts/nyon_statue.png";
import observatoryAnimation from "assets/sfts/mom/mom_observatory_animation.webp";
import { SUNNYSIDE } from "assets/sunnyside";
import { Modal } from "components/ui/Modal";
import { Panel } from "components/ui/Panel";
import { Loading } from "features/auth/components";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { GRID_WIDTH_PX, PIXEL_SCALE } from "features/game/lib/constants";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useSound } from "lib/utils/hooks/useSound";
import type { FarmModalRequest } from "../bridge/GameBridge";
import { MODAL_EXIT_MS, useKeptRequests } from "./keptModals";

/**
 * Collectibles whose click opens a modal of their own instead of the SFT
 * popover. Phaser detects the click; the modal content mirrors the DOM
 * component named on each host.
 */

/** [NyonStatue.tsx] the lore panel. */
const NyonStatueModal: React.FC<{ show: boolean; onClose: () => void }> = ({
  show,
  onClose,
}) => {
  const { t } = useAppTranslation();
  return (
    <Modal show={show} onHide={onClose}>
      <Panel>
        <img
          src={SUNNYSIDE.icons.close}
          className="absolute cursor-pointer z-20"
          onClick={onClose}
          style={{
            top: `${PIXEL_SCALE * 6}px`,
            right: `${PIXEL_SCALE * 6}px`,
            width: `${PIXEL_SCALE * 11}px`,
          }}
        />
        <div className="flex flex-col items-cetner justify-content-between">
          <div className="flex justify-content m-2">
            <img
              style={{ width: `${GRID_WIDTH_PX * 1.5}px` }}
              className="img-highlight mr-2"
              src={nyonStatue}
              alt="Nyon Statue"
            />
            <div className="ml-2 mt-3">
              <span className="text-xs block">{t("nyonStatue.memory")}</span>
              <span className="block">{"Nyon Lann"}</span>
            </div>
          </div>
          <div className="flex-1 ml-2 mr-2">
            <span className="block mb-2 text-xs">
              {t("nyonStatue.description")}
            </span>
          </div>
        </div>
      </Panel>
    </Modal>
  );
};

/**
 * [Observatory.tsx] the telescope animation with its looping sound; closes
 * itself 26s after the animation loads.
 */
const ObservatoryModal: React.FC<{ show: boolean; onClose: () => void }> = ({
  show,
  onClose,
}) => {
  "use no memo";

  // A fresh query string replays the animation from its first frame.
  const [playRand] = useState(() => Math.random() + 1);
  const [loading, setLoading] = useState(true);
  const timer = useRef<number | undefined>(undefined);
  const { play, isPlaying, stop } = useSound("observatory");

  const close = () => {
    stop();
    window.clearTimeout(timer.current);
    onClose();
  };

  useEffect(
    () => () => {
      stop();
      window.clearTimeout(timer.current);
    },
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return (
    <Modal show={show} onHide={close}>
      <CloseButtonPanel onClose={close}>
        {loading && <Loading />}
        <div className="bg-[#1b1c1b] pb-3" hidden={loading}>
          <img
            src={`${observatoryAnimation}?rand=${playRand}`}
            alt="Telescope Animation"
            onLoad={() => {
              setLoading(false);
              if (!isPlaying()) {
                play();
                timer.current = window.setTimeout(close, 26000);
              }
            }}
          />
        </div>
      </CloseButtonPanel>
    </Modal>
  );
};

export const CollectibleModals: React.FC<{
  open: FarmModalRequest | undefined;
  onClose: () => void;
}> = ({ open, onClose }) => {
  // [Observatory.tsx] a fresh animation per open: fade out, then unmount.
  const observatory = useKeptRequests(
    open,
    "observatory",
    undefined,
    MODAL_EXIT_MS,
  );
  return (
    <>
      {/* [NyonStatue.tsx] always mounted */}
      <NyonStatueModal show={open?.name === "nyonStatue"} onClose={onClose} />
      {observatory.map(({ key, show }) => (
        <ObservatoryModal key={key} show={show} onClose={onClose} />
      ))}
    </>
  );
};
