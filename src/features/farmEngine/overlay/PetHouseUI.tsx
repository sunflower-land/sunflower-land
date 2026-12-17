import React, { useContext, useState } from "react";
import { useSelector } from "@xstate/react";

import followIcon from "assets/icons/follow.webp";
import sleepIcon from "assets/icons/sleep.webp";
import unfollowIcon from "assets/icons/unfollow.webp";
import { SUNNYSIDE } from "assets/sunnyside";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import type { PetName } from "features/game/types/pets";
import { isPetNapping, isPetNeglected } from "features/game/types/pets";
import { UpgradeBuildingModal } from "features/game/expansion/components/UpgradeBuildingModal";
import { PetHouseModal } from "features/island/buildings/components/building/petHouse/PetHouseModal";
import { useVisiting } from "lib/utils/visitUtils";
import { useNow } from "lib/utils/hooks/useNow";
import { playActionSound } from "lib/utils/actionSounds";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import type { GameBridge } from "../bridge/GameBridge";
import { interiorRoomRect } from "../layers/InteriorBackdropLayer";
import { AnchorRender } from "./FarmOverlay";
import type { ScreenRect } from "../bridge/anchors";

/**
 * Pet house chrome that stays React [petHouse/PetHouseInside.tsx]: the pet
 * guide disc, the quick pet-all button (when pets are napping) and the
 * upgrade disc, all floating above the room, plus their modals.
 */

const ROOM_ANCHOR = "interior-room";

const _petHouse = (state: MachineState) => state.context.state.petHouse;
const _commonPets = (state: MachineState) =>
  state.context.state.pets?.common ?? {};
const _petNFTs = (state: MachineState) => state.context.state.pets?.nfts ?? {};
const _landscaping = (state: MachineState) => state.matches("landscaping");
const _island = (state: MachineState) => state.context.state.island;

export const PetHouseUI: React.FC<{ bridge: GameBridge }> = ({ bridge }) => {
  const { gameService } = useContext(Context);
  const { isVisiting } = useVisiting();
  const { t } = useAppTranslation();

  const petHouse = useSelector(gameService, _petHouse);
  const commonPets = useSelector(gameService, _commonPets);
  const petNFTs = useSelector(gameService, _petNFTs);
  const landscaping = useSelector(gameService, _landscaping);

  const [showUpgrade, setShowUpgrade] = useState(false);
  const [showPetModal, setShowPetModal] = useState(false);

  // [PetHouseInside.tsx] common-pet PLACEMENT lives in petHouse.pets; the
  // behaviour record (naps) lives in pets.common.
  const now = useNow({ live: true });
  const placedCommonIds = (
    Object.keys(petHouse?.pets ?? {}) as PetName[]
  ).filter((name) => petHouse?.pets?.[name]?.some((pet) => !!pet.coordinates));
  const nappingPetIds: Array<PetName | number> = [
    ...placedCommonIds.filter(
      (name) =>
        isPetNapping(commonPets[name], now) &&
        !isPetNeglected(commonPets[name], now),
    ),
    ...Object.entries(petNFTs)
      .filter(([, pet]) => !!pet.coordinates && pet.location === "petHouse")
      .map(([id]) => Number(id))
      .filter(
        (id) =>
          isPetNapping(petNFTs[id], now) && !isPetNeglected(petNFTs[id], now),
      ),
  ];

  // [PetHouseInside.tsx] the quick button names the pets it will pet.
  const nappingPetNames = nappingPetIds
    .map((id) =>
      typeof id === "number" ? petNFTs[id]?.name : commonPets[id]?.name,
    )
    .filter(Boolean)
    .join(", ");

  const handlePetAll = () => {
    nappingPetIds.forEach((petId) => {
      bridge.dispatch({ type: "pet.pet", petId });
    });
    if (nappingPetIds.length > 0) playActionSound("pet");
  };

  const level = Math.min(petHouse?.level ?? 1, 3);
  const nextLevel = Math.min(level + 1, 3);

  // [PetHouseInside.tsx] the discs live inside the zoomed board, so they
  // scale with the camera like the room does.
  const island = useSelector(gameService, _island);
  const room = interiorRoomRect("petHouse", island.type, petHouse?.level ?? 1);

  const disc = (right: number) => ({
    width: `${PIXEL_SCALE * 18}px`,
    height: `${PIXEL_SCALE * 19}px`,
    right: `${right}px`,
    top: `${-20 * PIXEL_SCALE}px`,
  });

  // The discs follow the camera inside AnchorRender, so this host (naps,
  // selectors, modals) doesn't re-render on every pan frame.
  const renderDiscs = (rect: ScreenRect) => {
    if (!room) return null;
    const scale = rect.width / (room.width * PIXEL_SCALE);
    // [PetHouseInside.tsx] the chrome is positioned against the room's
    // wrapper, which the img's half-tile `left` nudge doesn't move; the
    // anchor is the nudged art box, so take the nudge back out.
    const nudge = (rect.width / room.width) * (room.offsetX ?? 0);
    return (
      <div
        className="absolute pointer-events-none"
        style={{
          left: `${rect.left - nudge}px`,
          top: `${rect.top}px`,
          width: 0,
          height: 0,
          transform: `scale(${scale})`,
          transformOrigin: "0 0",
        }}
      >
        <div
          className="relative"
          style={{
            width: `${room.width * PIXEL_SCALE}px`,
            height: `${room.height * PIXEL_SCALE}px`,
          }}
        >
          {/* Pet guide disc [PetHouseInside.tsx right -5, top -20] */}
          <div
            className="absolute cursor-pointer z-10 hover:img-highlight pointer-events-auto"
            style={disc(-5 * PIXEL_SCALE)}
            onClick={() => setShowPetModal(true)}
          >
            <img className="w-full" src={SUNNYSIDE.icons.disc} />
            <img
              className="absolute"
              src={followIcon}
              style={{
                width: `${PIXEL_SCALE * 10}px`,
                right: `${PIXEL_SCALE * 4}px`,
                top: `${PIXEL_SCALE * 4}px`,
              }}
            />
          </div>

          {/* Quick pet-all [PetHouseInside.tsx right 15, top -20] */}
          {nappingPetIds.length > 0 && (
            <button
              type="button"
              aria-label={t("pets.petPet", { pet: nappingPetNames })}
              className="absolute cursor-pointer z-10 hover:img-highlight p-0 border-0 bg-transparent pointer-events-auto"
              style={disc(15 * PIXEL_SCALE)}
              onClick={handlePetAll}
            >
              <img className="w-full" src={SUNNYSIDE.icons.disc} alt="" />
              <img
                className="absolute"
                src={unfollowIcon}
                alt=""
                style={{
                  width: `${PIXEL_SCALE * 10}px`,
                  right: `${PIXEL_SCALE * 4}px`,
                  top: `${PIXEL_SCALE * 4}px`,
                }}
              />
              <img
                className="absolute"
                src={sleepIcon}
                alt=""
                style={{
                  width: `${PIXEL_SCALE * 6}px`,
                  right: `${PIXEL_SCALE * 4}px`,
                  top: `${PIXEL_SCALE * 4}px`,
                }}
              />
            </button>
          )}

          {/* Upgrade disc [PetHouseInside.tsx left 9, top -20] */}
          <img
            src={SUNNYSIDE.icons.upgrade_disc}
            alt="Upgrade Building"
            className="absolute cursor-pointer z-10 pointer-events-auto"
            style={{
              width: `${PIXEL_SCALE * 18}px`,
              left: `${9 * PIXEL_SCALE}px`,
              top: `${-20 * PIXEL_SCALE}px`,
            }}
            onClick={() => setShowUpgrade(true)}
          />
        </div>
      </div>
    );
  };

  return (
    <>
      {!landscaping && !isVisiting && (
        <AnchorRender anchorId={ROOM_ANCHOR} render={renderDiscs} />
      )}

      <UpgradeBuildingModal
        buildingName="Pet House"
        currentLevel={level}
        nextLevel={nextLevel}
        show={showUpgrade}
        onClose={() => setShowUpgrade(false)}
      />

      <PetHouseModal
        show={showPetModal}
        onClose={() => setShowPetModal(false)}
      />
    </>
  );
};
