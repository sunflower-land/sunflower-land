import React, { useContext } from "react";
import { useSelector } from "@xstate/react";

import { SUNNYSIDE } from "assets/sunnyside";
import { Modal } from "components/ui/Modal";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { Context } from "features/game/GameProvider";
import { ModalContext } from "features/game/components/modal/ModalProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import type { Bumpkin, Airdrop as IAirdrop } from "features/game/types/game";
import type { BumpkinParts } from "lib/utils/tokenUriBuilder";
import type { PetName } from "features/game/types/pets";
import { isPetNeglected, isPetOfTypeFed } from "features/game/types/pets";
import { BumpkinModal } from "features/bumpkins/components/BumpkinModal";
import { BumpkinEquip } from "features/bumpkins/components/BumpkinEquip";
import { PetModal } from "features/island/pets/PetModal";
import { AirdropModal } from "features/game/expansion/components/Airdrop";
import { FarmHelped } from "features/island/hud/components/FarmHelped";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useNow } from "lib/utils/hooks/useNow";
import type { FarmModalRequest } from "../bridge/GameBridge";

/**
 * The React halves of character clicks [PlayerRenderer/PetRenderer/
 * AirdropRenderer]: the same modals the DOM components mount locally
 * [PlayerNPC.tsx / FarmHand.tsx / LandPetNFT.tsx / Airdrop.tsx].
 */

const _state = (state: MachineState) => state.context.state;
const _pets = (state: MachineState) => state.context.state.pets;
const _bumpkinEquipped = (state: MachineState) =>
  state.context.state.bumpkin.equipped;

/** [PlayerNPC.tsx] own-bumpkin modal; whole state only while it is open. */
const BumpkinPlayerHost: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { gameService } = useContext(Context);
  const state = useSelector(gameService, _state);
  return (
    <Modal show onHide={onClose} size="lg">
      <BumpkinModal
        initialTab="feed"
        forceTab
        onClose={onClose}
        bumpkin={state.bumpkin as Bumpkin}
        inventory={state.inventory}
        readonly={false}
        gameState={state}
      />
    </Modal>
  );
};

export const CharacterModals: React.FC<{
  open: FarmModalRequest | undefined;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const { gameService } = useContext(Context);
  const bumpkinEquipped = useSelector(gameService, _bumpkinEquipped);

  const data = (open?.data ?? {}) as Record<string, unknown>;

  return (
    <>
      {/* [PlayerNPC.tsx] own-bumpkin modal */}
      {open?.name === "bumpkinPlayer" && (
        <BumpkinPlayerHost onClose={onClose} />
      )}

      {/* [FarmHand.tsx] equip modal */}
      {open?.name === "farmHandEquip" && (
        <FarmHandEquipHost id={data.id as string} onClose={onClose} />
      )}

      {/* [LandPetNFT.tsx / LandPet.tsx] */}
      {open?.name === "pet" && (
        <PetModalHost
          nftId={data.nftId as number | undefined}
          commonName={data.commonName as PetName | undefined}
          onClose={onClose}
        />
      )}

      {/* [Airdrop.tsx] */}
      {open?.name === "airdrop" && (
        <AirdropModalHost id={data.id as string} onClose={onClose} />
      )}

      {/* [Clutter.tsx / VisitingPet.tsx onComplete] no backdrop, Escape or
          X close: FarmHelped's own button sends farm.helped. */}
      {open?.name === "farmHelped" && (
        <Modal show>
          <CloseButtonPanel bumpkinParts={bumpkinEquipped}>
            <FarmHelped onClose={onClose} />
          </CloseButtonPanel>
        </Modal>
      )}
    </>
  );
};

const FarmHandEquipHost: React.FC<{ id: string; onClose: () => void }> = ({
  id,
  onClose,
}) => {
  const { gameService } = useContext(Context);
  const farmHand = useSelector(
    gameService,
    (state: MachineState) => state.context.state.farmHands.bumpkins?.[id],
  );
  const { t } = useAppTranslation();
  if (!farmHand) return null;

  return (
    <Modal show onHide={onClose} size="lg">
      <CloseButtonPanel
        onClose={onClose}
        tabs={[
          {
            id: "equip",
            icon: SUNNYSIDE.icons.wardrobe,
            name: t("equip"),
          },
        ]}
      >
        <BumpkinEquip
          farmHandId={id}
          equipment={farmHand.equipped as BumpkinParts}
          // [FarmHand.tsx] the modal can switch to the Bumpkin or another
          // farm hand; it reports which one was dressed.
          onEquip={(equipment, farmHandId) => {
            if (farmHandId) {
              gameService.send("farmHand.equipped", {
                id: farmHandId,
                equipment,
              });
            } else {
              gameService.send("bumpkin.equipped", { equipment });
            }
          }}
        />
      </CloseButtonPanel>
    </Modal>
  );
};

const PetModalHost: React.FC<{
  nftId?: number;
  commonName?: PetName;
  onClose: () => void;
}> = ({ nftId, commonName, onClose }) => {
  const { gameService } = useContext(Context);
  const pets = useSelector(gameService, _pets);
  const now = useNow();

  if (nftId !== undefined) {
    const pet = pets?.nfts?.[nftId];
    if (!pet?.traits) return null;
    return (
      <PetModal
        show
        onClose={onClose}
        data={pet}
        isNeglected={isPetNeglected(pet, now)}
        isTypeFed={isPetOfTypeFed({
          nftPets: pets?.nfts ?? {},
          petType: pet.traits.type,
          id: nftId,
          now,
        })}
        petType={pet.traits.type}
      />
    );
  }

  if (commonName) {
    const pet = pets?.common?.[commonName];
    if (!pet) return null;
    return (
      <PetModal
        show
        onClose={onClose}
        data={pet}
        isNeglected={isPetNeglected(pet, now)}
      />
    );
  }

  return null;
};

const AirdropModalHost: React.FC<{ id: string; onClose: () => void }> = ({
  id,
  onClose,
}) => {
  const { gameService } = useContext(Context);
  const { openModal } = useContext(ModalContext);
  const airdrop = useSelector(gameService, (state: MachineState) =>
    state.context.state.airdrops?.find((candidate) => candidate.id === id),
  ) as IAirdrop | undefined;
  if (!airdrop) return null;

  // [Airdrop.tsx onClaimed] the expansion-seven airdrop leads into the
  // marketplace tutorial.
  const onClaimed = () => {
    onClose();
    if (airdrop.id === "expansion-seven-airdrop") {
      openModal("MARKETPLACE_TUTORIAL");
    }
  };

  return (
    <Modal show onHide={onClose}>
      <CloseButtonPanel onClose={onClose}>
        <AirdropModal
          airdrop={airdrop}
          onClose={onClose}
          onClaimed={onClaimed}
        />
      </CloseButtonPanel>
    </Modal>
  );
};
