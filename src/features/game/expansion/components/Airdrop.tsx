import { useSelector } from "@xstate/react";
import React, { useContext, useState } from "react";
import { Modal } from "components/ui/Modal";

import { Context } from "features/game/GameProvider";
import { ModalContext } from "features/game/components/modal/ModalProvider";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { SUNNYSIDE } from "assets/sunnyside";
import type { Airdrop as IAirdrop } from "features/game/types/game";
import { ClaimReward } from "./ClaimReward";
import type { MachineState } from "features/game/lib/gameMachine";

const _gameMachineState = (state: MachineState) => state;

export const AirdropModal: React.FC<{
  airdrop: IAirdrop;
  onClose?: () => void;
  onClaimed: () => void;
}> = ({ airdrop, onClose, onClaimed }) => {
  const { gameService } = useContext(Context);

  const claim = () => {
    gameService.send({ type: "airdrop.claimed", id: airdrop.id });

    onClaimed();
  };

  return <ClaimReward reward={airdrop} onClaim={claim} onClose={onClose} />;
};

interface Props {
  airdrop: IAirdrop;
}
export const Airdrop: React.FC<Props> = ({ airdrop }) => {
  const { showAnimations } = useContext(Context);
  const { openModal } = useContext(ModalContext);
  const [showModal, setShowModal] = useState(false);

  const onClaimed = () => {
    setShowModal(false);
    if (airdrop.id === "expansion-seven-airdrop") {
      openModal("MARKETPLACE_TUTORIAL");
    }
  };

  return (
    <>
      <Modal show={showModal} onHide={() => setShowModal(false)}>
        <CloseButtonPanel onClose={() => setShowModal(false)}>
          <AirdropModal airdrop={airdrop} onClaimed={onClaimed} />
        </CloseButtonPanel>
      </Modal>

      <div
        className="absolute left-0 top-0 cursor-pointer hover:img-highlight"
        onClick={() => setShowModal(true)}
        style={{
          width: `${PIXEL_SCALE * 16}px`,
          height: `${PIXEL_SCALE * 16}px`,
        }}
      >
        <img
          src={SUNNYSIDE.decorations.treasure_chest}
          className="absolute bulge-repeat pointer-events-none"
          style={{
            width: `${PIXEL_SCALE * 16}px`,
          }}
        />
        <img
          src={SUNNYSIDE.icons.expression_alerted}
          className={
            "absolute pointer-events-none" +
            (showAnimations ? " animate-float" : "")
          }
          style={{
            left: `${PIXEL_SCALE * 6}px`,
            top: `${PIXEL_SCALE * -12}px`,
            width: `${PIXEL_SCALE * 4}px`,
          }}
        />
      </div>
    </>
  );
};

/**
 * Display airdrops that have no coordinates
 */
export const AirdropPopup: React.FC = () => {
  const { gameService } = useContext(Context);
  const { openModal } = useContext(ModalContext);
  const state = useSelector(gameService, _gameMachineState);

  const airdrop = state.context.state.airdrops?.find(
    (airdrop) => !airdrop.coordinates,
  );

  if (!airdrop) {
    return null;
  }

  const isAirdropNegative = Object.values(airdrop.items).some(
    (amount) => amount < 0,
  );

  const onClose = () => gameService.send({ type: "CLOSE" });

  const onClaimed = () => {
    onClose();
    if (airdrop.id === "expansion-seven-airdrop") {
      openModal("MARKETPLACE_TUTORIAL");
    }
  };

  return (
    <AirdropModal
      airdrop={airdrop}
      onClaimed={onClaimed}
      onClose={isAirdropNegative ? undefined : onClose}
    />
  );
};
