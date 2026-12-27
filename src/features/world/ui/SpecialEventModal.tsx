import React, { useContext } from "react";

import type { SpecialEventName } from "features/game/types/specialEvents";
import type { NPCName } from "lib/npcs";
import { SpecialEventModalContent } from "./SpecialEventModalContent";
import { Context } from "features/game/GameProvider";
import { useSelector } from "@xstate/react";
import { Modal } from "components/ui/Modal";
import type { MachineState } from "features/game/lib/gameMachine";

const _gameMachineState = (state: MachineState) => state;

interface SpecialEventModalProps {
  npc: NPCName;
  eventName: SpecialEventName;
  onClose: () => void;
  show: boolean;
}

export const SpecialEventModal: React.FC<SpecialEventModalProps> = ({
  npc,
  eventName,
  onClose,
  show,
}) => {
  const { gameService } = useContext(Context);
  const {
    context: { state },
  } = useSelector(gameService, _gameMachineState);

  const event = state.specialEvents.current[eventName];

  if (!event || !event.isEligible) {
    return null;
  }

  return (
    <Modal show={show} onHide={onClose}>
      <SpecialEventModalContent
        npcName={npc}
        eventName={eventName}
        onClose={onClose}
        event={event}
      />
    </Modal>
  );
};
