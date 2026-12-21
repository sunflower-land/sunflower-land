import React, { useContext, useState } from "react";
import { useSelector } from "@xstate/react";

import { SUNNYSIDE } from "assets/sunnyside";
import { Modal } from "components/ui/Modal";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { ModalContext } from "features/game/components/modal/ModalProvider";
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
import {
  useCloseWhenMissing,
  useKeptRequests,
  useStateWhileShown,
} from "./keptModals";

/**
 * The React halves of character clicks [PlayerRenderer/PetRenderer/
 * AirdropRenderer]: the same modals the DOM components mount locally
 * [PlayerNPC.tsx / FarmHand.tsx / LandPetNFT.tsx / Airdrop.tsx].
 */

const _pets = (state: MachineState) => state.context.state.pets;
const _bumpkinEquipped = (state: MachineState) =>
  state.context.state.bumpkin.equipped;

type HostData = Record<string, unknown>;
const _byId = (data: HostData) => String(data.id);
const _byPet = (data: HostData) =>
  data.nftId !== undefined ? `nft#${data.nftId}` : `common#${data.commonName}`;

export const CharacterModals: React.FC<{
  open: FarmModalRequest | undefined;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const { gameService } = useContext(Context);
  const bumpkinEquipped = useSelector(gameService, _bumpkinEquipped);

  // [FarmHand.tsx / LandPet.tsx / Airdrop.tsx] one always-mounted modal per
  // instance, so each closes with its sound and fade.
  const farmHands = useKeptRequests<HostData>(open, "farmHandEquip", _byId);
  const pets = useKeptRequests<HostData>(open, "pet", _byPet);
  const airdrops = useKeptRequests<HostData>(open, "airdrop", _byId);

  return (
    <>
      {/* [PlayerNPC.tsx] own-bumpkin modal */}
      <BumpkinPlayerHost
        show={open?.name === "bumpkinPlayer"}
        onClose={onClose}
      />

      {/* [FarmHand.tsx] equip modal */}
      {farmHands.map(({ key, data, show }) => (
        <FarmHandEquipHost
          key={key}
          show={show}
          id={data.id as string}
          onClose={onClose}
        />
      ))}

      {/* [LandPetNFT.tsx / LandPet.tsx] */}
      {pets.map(({ key, data, show }) => (
        <PetModalHost
          key={key}
          show={show}
          nftId={data.nftId as number | undefined}
          commonName={data.commonName as PetName | undefined}
          onClose={onClose}
        />
      ))}

      {/* [Airdrop.tsx] */}
      {airdrops.map(({ key, data, show }) => (
        <AirdropModalHost
          key={key}
          show={show}
          id={data.id as string}
          onClose={onClose}
        />
      ))}

      {/* [Clutter.tsx / VisitingPet.tsx onComplete] no backdrop, Escape or
          X close: FarmHelped's own button sends farm.helped. */}
      <Modal show={open?.name === "farmHelped"}>
        <CloseButtonPanel bumpkinParts={bumpkinEquipped}>
          <FarmHelped onClose={onClose} />
        </CloseButtonPanel>
      </Modal>
    </>
  );
};

/** [PlayerNPC.tsx] own-bumpkin modal; whole state only while it is open. */
const BumpkinPlayerHost: React.FC<{ show: boolean; onClose: () => void }> = ({
  show,
  onClose,
}) => {
  const state = useStateWhileShown(show);
  return (
    <Modal show={show} onHide={onClose} size="lg">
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

const FarmHandEquipHost: React.FC<{
  show: boolean;
  id: string;
  onClose: () => void;
}> = ({ show, id, onClose }) => {
  const { gameService } = useContext(Context);
  const farmHand = useSelector(
    gameService,
    (state: MachineState) => state.context.state.farmHands.bumpkins?.[id],
  );
  const { t } = useAppTranslation();
  // [Land.tsx farmHandElements] the modal lives inside the placed hand, so
  // it unmounts when the hand leaves the surface it was opened on — e.g. a
  // promotion swapping it with the Bumpkin [promoteFarmhand.ts]. The host
  // stays mounted, so the surface is re-read on every open.
  const placedAt = farmHand?.coordinates
    ? (farmHand.location ?? "farm")
    : undefined;
  const [openedAt, setOpenedAt] = useState(placedAt);
  const [wasShown, setWasShown] = useState(show);
  if (show !== wasShown) {
    setWasShown(show);
    if (show) setOpenedAt(placedAt);
  }
  const detached = !farmHand || placedAt !== openedAt;
  useCloseWhenMissing(show, !detached, onClose);
  if (!farmHand || detached) return null;

  return (
    <Modal show={show} onHide={onClose} size="lg">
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
              gameService.send({
                type: "farmHand.equipped",
                id: farmHandId,
                equipment,
              });
            } else {
              gameService.send({ type: "bumpkin.equipped", equipment });
            }
          }}
        />
      </CloseButtonPanel>
    </Modal>
  );
};

const PetModalHost: React.FC<{
  show: boolean;
  nftId?: number;
  commonName?: PetName;
  onClose: () => void;
}> = ({ show, nftId, commonName, onClose }) => {
  const { gameService } = useContext(Context);
  const pets = useSelector(gameService, _pets);
  // Fresh on every open: the host stays mounted between visits.
  const now = useNow({ live: show });

  const present =
    nftId !== undefined
      ? !!pets?.nfts?.[nftId]?.traits
      : !!commonName && !!pets?.common?.[commonName];
  useCloseWhenMissing(show, present, onClose);

  if (nftId !== undefined) {
    const pet = pets?.nfts?.[nftId];
    if (!pet?.traits) return null;
    return (
      <PetModal
        show={show}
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
        show={show}
        onClose={onClose}
        data={pet}
        isNeglected={isPetNeglected(pet, now)}
      />
    );
  }

  return null;
};

const AirdropModalHost: React.FC<{
  show: boolean;
  id: string;
  onClose: () => void;
}> = ({ show, id, onClose }) => {
  const { openModal } = useContext(ModalContext);
  const { gameService } = useContext(Context);
  const airdrop = useSelector(gameService, (state: MachineState) =>
    state.context.state.airdrops?.find((candidate) => candidate.id === id),
  ) as IAirdrop | undefined;
  useCloseWhenMissing(show, !!airdrop, onClose);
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
    <Modal show={show} onHide={onClose}>
      <CloseButtonPanel onClose={onClose}>
        {/* [Airdrop.tsx:48-52] no onClose: ClaimReward then has no extra
            Close button beside Claim; the panel's X closes it. */}
        <AirdropModal airdrop={airdrop} onClaimed={onClaimed} />
      </CloseButtonPanel>
    </Modal>
  );
};
