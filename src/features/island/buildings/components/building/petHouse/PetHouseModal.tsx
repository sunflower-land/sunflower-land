import React, { useContext, useState } from "react";
import { useSelector } from "@xstate/react";
import { Modal } from "components/ui/Modal";
import { Dropdown } from "components/ui/Dropdown";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { Context } from "features/game/GameProvider";
import { ITEM_DETAILS } from "features/game/types/images";
import { getKeys, getObjectEntries } from "lib/object";
import type { PetNFT } from "features/game/types/pets";
import { ManagePets } from "./ManagePets";
import { OuterPanel } from "components/ui/Panel";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { PetGuide, PetGuideButton } from "features/pets/petGuide/PetGuide";
import { SUNNYSIDE } from "assets/sunnyside";
import foodIcon from "assets/food/chicken_drumstick.png";
import { betaFeatureFlag } from "lib/flags";
import type { MachineState } from "features/game/lib/gameMachine";
import { useLocalStorage } from "lib/utils/hooks/useLocalStorage";
import { useNow } from "lib/utils/hooks/useNow";
import { sortActivePets, type ActivePet, type PetSort } from "./sortActivePets";

interface Props {
  show: boolean;
  onClose: () => void;
}

type PetHouseTab = "pets" | "guide";
type BetaPetHouseTab = "pets" | "feed" | "guides";

const sortLabels = {
  default: "pets.sort.default",
  level: "pets.sort.level",
  energy: "pets.sort.energy",
} as const;
const sortOptions = getKeys(sortLabels);

const _pets = (state: MachineState) => state.context.state.pets;
const _petHousePets = (state: MachineState) =>
  state.context.state.petHouse?.pets;
const _hasTabsAccess = (state: MachineState) =>
  betaFeatureFlag(state.context.state);
const _resetTransactionId = (state: MachineState) =>
  state.matches("resettingPetRequests") ||
  state.matches("resettingPetRequestsSuccess")
    ? state.context.transactionId
    : undefined;

export const PetHouseModal: React.FC<Props> = ({ show, onClose }) => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);
  const [tab, setTab] = useState<PetHouseTab>("pets");
  const [betaTab, setBetaTab] = useState<BetaPetHouseTab>("pets");
  const pets = useSelector(gameService, _pets);
  const petHousePets = useSelector(gameService, _petHousePets);
  const hasTabsAccess = useSelector(gameService, _hasTabsAccess);
  const resetTransactionId = useSelector(gameService, _resetTransactionId);
  const [submittedResetId, setSubmittedResetId] = useState<string>();
  const isHouseReset =
    resetTransactionId !== undefined && resetTransactionId === submittedResetId;
  const now = useNow({ live: hasTabsAccess, intervalMs: 30_000 });
  const [sort, setSort] = useLocalStorage<PetSort>(
    "petHouse.petSort",
    "default",
    {
      parse: (value) =>
        value === "level" || value === "energy" ? value : "default",
      serialize: (value) => value,
    },
  );
  const [order, setOrder] = useState<{
    key: string;
    ids: ActivePet[0][];
  }>();

  if (!pets) {
    return null;
  }

  const { common = {}, nfts = {} } = pets;

  // Get common pets placed in pet house
  const activeCommonPets = getObjectEntries(common).filter(([petName, pet]) => {
    if (!pet) return false;
    const placedInPetHouse = petHousePets?.[petName]?.some(
      (item) => !!item.coordinates,
    );
    return placedInPetHouse;
  });

  // Get NFT pets placed in pet house
  const activeNFTPets: [number, PetNFT][] = Object.entries(nfts)
    .filter(
      ([, petNFT]) => petNFT.location === "petHouse" && !!petNFT.coordinates,
    )
    .map(([id, petNFT]) => [Number(id), petNFT]);

  // Combine both pet types
  const activePets: ActivePet[] = [...activeCommonPets, ...activeNFTPets];

  // Store IDs so live pet data updates without moving the cards. Rebuild the
  // order when opening the modal, changing the sort, or adding/removing a pet.
  const orderKey =
    show && hasTabsAccess
      ? JSON.stringify([sort, activePets.map(([id]) => id).sort()])
      : undefined;
  if (orderKey !== order?.key) {
    setOrder(
      orderKey
        ? {
            key: orderKey,
            ids: sortActivePets(activePets, sort, now).map(([id]) => id),
          }
        : undefined,
    );
  }

  if (hasTabsAccess) {
    const petsById = new Map(activePets.map((entry) => [entry[0], entry]));
    const sortedPets = order?.ids.flatMap((id) => {
      const pet = petsById.get(id);
      return pet ? [pet] : [];
    });

    // The reset panel owns Continue until the successful reset is acknowledged.
    const close = isHouseReset ? undefined : onClose;

    return (
      <Modal show={show} onHide={close} size="lg">
        <CloseButtonPanel
          onClose={close}
          currentTab={betaTab}
          setCurrentTab={setBetaTab}
          tabs={[
            {
              id: "pets",
              icon: ITEM_DETAILS.Barkley.image,
              name: t("pets"),
              disabled: isHouseReset && betaTab !== "pets",
            },
            {
              id: "feed",
              icon: foodIcon,
              name: t("pets.feed"),
              disabled: isHouseReset && betaTab !== "feed",
            },
            {
              id: "guides",
              icon: SUNNYSIDE.icons.expression_confused,
              name: t("pets.tabGuides"),
              disabled: isHouseReset && betaTab !== "guides",
            },
          ]}
          container={OuterPanel}
        >
          {betaTab === "guides" ? (
            <PetGuide />
          ) : (
            <ManagePets
              key={betaTab}
              activePets={activePets}
              sortedPets={sortedPets}
              isResettingRequests={resetTransactionId !== undefined}
              onResetRequestsStarted={setSubmittedResetId}
              tabDisplay={betaTab === "pets" ? "fetching" : "feeding"}
              sortControl={
                activePets.length > 1 && (
                  <Dropdown
                    className="w-full text-xs sm:w-52"
                    options={sortOptions}
                    value={sort}
                    getOptionLabel={(value) => t(sortLabels[value as PetSort])}
                    onChange={(value) => {
                      const option = sortOptions.find(
                        (option) => option === value,
                      );
                      if (option) setSort(option);
                    }}
                  />
                )
              }
            />
          )}
        </CloseButtonPanel>
      </Modal>
    );
  }

  return (
    <Modal show={show} onHide={onClose} size="lg">
      {tab !== "guide" && (
        <div className="flex flex-row gap-2 items-center justify-end">
          <PetGuideButton
            onShow={() => {
              setTab("guide");
            }}
          />
        </div>
      )}
      <CloseButtonPanel
        onClose={onClose}
        tabs={[
          {
            id: "pets",
            icon: ITEM_DETAILS.Barkley.image,
            name: t("pets.manage"),
          },
        ]}
        container={OuterPanel}
      >
        {tab === "pets" && <ManagePets activePets={activePets} />}
        {tab === "guide" && <PetGuide onClose={() => setTab("pets")} />}
      </CloseButtonPanel>
    </Modal>
  );
};
