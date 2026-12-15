import { useSelector } from "@xstate/react";
import React, { useContext } from "react";
import { Context } from "features/game/GameProvider";
import { ModalContext } from "features/game/components/modal/ModalProvider";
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
