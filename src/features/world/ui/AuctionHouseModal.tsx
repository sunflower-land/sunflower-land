import { useSelector } from "@xstate/react";
import { Context } from "features/game/GameProvider";
import { AuctioneerModal } from "features/retreat/components/auctioneer/AuctioneerModal";
import React, { useContext } from "react";
import type { MachineState } from "features/game/lib/gameMachine";
import { playActionSound } from "lib/utils/actionSounds";

const _gameMachineState = (state: MachineState) => state;

interface Props {
  id: number;
  isOpen: boolean;
  closeModal: () => void;
}
export const AuctionHouseModal: React.FC<Props> = ({
  id,
  isOpen,
  closeModal,
}) => {
  const { gameService } = useContext(Context);
  const gameState = useSelector(gameService, _gameMachineState);
  const {
    context: { state, linkedWallet },
  } = gameState;

  return (
    <AuctioneerModal
      farmId={id}
      isOpen={isOpen}
      onClose={closeModal}
      gameState={state}
      onUpdate={(state) => {
        gameService.send({ type: "UPDATE", state });
      }}
      onMint={() => {
        closeModal();
        gameService.send({
          type: "auction.claimed",
          effect: {
            type: "auction.claimed",
          },
        });
        const sub = gameService.subscribe((s) => {
          if (s.matches("claimingAuction")) return;
          sub.unsubscribe();
          if (s.matches("claimingAuctionSuccess"))
            playActionSound("claim_reward");
        });
      }}
      deviceTrackerId={gameState.context.deviceTrackerId as string}
      linkedAddress={linkedWallet}
    />
  );
};
