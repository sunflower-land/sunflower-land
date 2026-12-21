import { Archie } from "./archive/Archie";
import { ArchiveFishing } from "./archive/ArchiveFishing";
import { useSelector } from "@xstate/react";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { SpeakingModal } from "features/game/components/SpeakingModal";
import { type NPCName, NPC_WEARABLES, acknowledgeNPC } from "lib/npcs";
import React, { useContext, useEffect, useState } from "react";
import { Modal } from "components/ui/Modal";
import { DeliveryPanel } from "./deliveries/DeliveryPanel";

import { Birdie } from "./npcs/Birdie";
import { PotionMaster } from "features/helios/components/potions/component/PotionHouseShopItems";
import { Finn } from "./npcs/Finn";
import { Mayor } from "./npcs/Mayor";
import { Stylist } from "./stylist/Stylist";
import { AuctionHouseModal } from "./AuctionHouseModal";
import { translate } from "lib/i18n/translate";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { GarbageCollectorModal } from "features/helios/components/garbageCollector/components/GarbageCollectorModal";
import { Hopper } from "./npcs/Hopper";
import { JoinFactionModal } from "./factions/JoinFactionModal";
import { EmblemsTrading } from "./factions/emblemTrading/EmblemsTrading";
import { SecretMinigamesHubModal } from "./kingdom/SecretMinigamesHubModal";
import { OuterPanel } from "components/ui/Panel";
import { FactionKitchenPanel } from "./factions/FactionKitchenPanel";
import { PortalNPCExample } from "features/portal/example/components/PortalNPCExample";
import { FactionShop } from "./factionShop/FactionShop";
import { FactionPetPanel } from "./factions/FactionPetPanel";
import { TreasureShop } from "./beach/treasure_shop/TreasureShop";
import { Digby } from "./beach/Digby";
import { CropsAndChickens } from "./portals/CropsAndChickens";
import { ExampleDonations } from "./donations/ExampleDonations";
import { NPCS_WITH_ALERTS } from "../containers/BumpkinContainer";
import { HalloweenNPC } from "./npcs/HalloweenNPC";
import { SolarForge } from "./infernos/SolarForge";
import { WeatherShop } from "features/game/expansion/components/temperateSeason/WeatherShop";
import { ObsidianExchange } from "./infernos/ObsidianExchange";
import { PortalChooser } from "./portals/PortalChooser";
import { Rocketman } from "./npcs/Rocketman";
import { MegaBountyBoard } from "./flowerShop/MegaBountyBoard";
import { IncineratorModal } from "features/goblins/incinerator";
import { Context } from "features/game/GameProvider";
import { PetShop } from "features/pets/petShop/PetShop";
import { Streams } from "features/game/components/modal/components/Streams";
import { HalloweenGift } from "./HalloweenGift";
import type { MachineState } from "features/game/lib/gameMachine";
import { Holiday2026Gift } from "./Holiday2026Gift";

const _gameMachineState = (state: MachineState) => state;

class NpcModalManager {
  private listener?: (npc: NPCName, isOpen: boolean) => void;
  private closeListeners = new Set<() => void>();
  private opened = false;

  public get isOpen() {
    return this.opened;
  }

  public open(npc: NPCName) {
    if (this.listener) {
      this.opened = true;
      this.listener(npc, true);
    }
  }

  public close() {
    this.opened = false;
    this.closeListeners.forEach((cb) => cb());
  }

  /** Runs `cb` each time the NPC modal closes. Returns an unsubscribe. */
  public onClose(cb: () => void) {
    this.closeListeners.add(cb);
    return () => {
      this.closeListeners.delete(cb);
    };
  }

  public listen(cb: (npc: NPCName, isOpen: boolean) => void) {
    this.listener = cb;
  }
}

export const npcModalManager = new NpcModalManager();

interface Props {
  id: number;
}

export const NPCModals: React.FC<Props> = ({ id }) => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);
  const {
    context: { state },
  } = useSelector(gameService, _gameMachineState);

  const [npc, setNpc] = useState<NPCName>();

  useEffect(() => {
    npcModalManager.listen((npc) => {
      setNpc(npc);
    });

    return () => npcModalManager.close();
  }, []);

  const closeModal = () => {
    if (npc && !!NPCS_WITH_ALERTS[npc]) {
      acknowledgeNPC(npc);
    }
    setNpc(undefined);
    npcModalManager.close();
  };

  const isSeparateModal = npc === "Chun Long" || npc === "hammerin harry";

  return (
    <>
      <Modal show={!!npc && !isSeparateModal} onHide={closeModal}>
        {npc === "archie" && <Archie onClose={closeModal} />}
        {npc === "wade" && <ArchiveFishing onClose={closeModal} />}
        {npc === "chase" && <PetShop onClose={closeModal} />}
        {npc === "flopsy" && (
          <CloseButtonPanel
            title="Enjoying Easter?"
            onClose={closeModal}
            bumpkinParts={NPC_WEARABLES["flopsy"]}
          >
            <ExampleDonations onClose={closeModal} />
          </CloseButtonPanel>
        )}
        {npc === "ginger" && (
          <SpeakingModal
            onClose={closeModal}
            bumpkinParts={NPC_WEARABLES["ginger"]}
            message={[
              {
                text: t("npcDialogues.ginger.dialogue1"),
              },
              {
                text: t("npcDialogues.ginger.dialogue2"),
              },
            ]}
          />
        )}
        {npc === "elf" && (
          <SpeakingModal
            onClose={closeModal}
            bumpkinParts={NPC_WEARABLES["elf"]}
            message={[
              {
                text: t("npcDialogues.elf.dialogue1"),
              },
            ]}
          />
        )}
        {npc === "luna" && <HalloweenNPC onClose={closeModal} />}
        {npc === "rocket man" && <Rocketman onClose={closeModal} />}
        {npc === "portaller" && <PortalNPCExample onClose={closeModal} />}
        {npc === "poppy" && <MegaBountyBoard onClose={closeModal} />}
        {npc === "stella" && <Stylist onClose={closeModal} />}
        {npc === "grubnuk" && <DeliveryPanel npc={npc} onClose={closeModal} />}
        {npc === "eins" && <PotionMaster onClose={closeModal} />}
        {npc === "gunter" && <SolarForge onClose={closeModal} />}
        {npc === "gorga" && <ObsidianExchange onClose={closeModal} />}
        {npc === "hopper" && <Hopper onClose={closeModal} />}
        {npc === "bailey" && <WeatherShop onClose={closeModal} />}
        {npc === "gilda" && <DeliveryPanel npc={npc} onClose={closeModal} />}
        {npc === "digby" && <Digby onClose={closeModal} />}
        {npc === "pharaoh" && <DeliveryPanel npc={npc} onClose={closeModal} />}
        {npc === "petro" && (
          <SpeakingModal
            onClose={closeModal}
            bumpkinParts={NPC_WEARABLES["petro"]}
            message={[
              {
                text: translate("npc.Modal.Petro"),
              },
            ]}
          />
        )}

        {npc === "streamer" && <Streams onClose={closeModal} />}

        {npc === "marcus" && (
          <SpeakingModal
            onClose={closeModal}
            bumpkinParts={NPC_WEARABLES["marcus"]}
            message={[
              {
                text: translate("npc.Modal.Marcus"),
              },
            ]}
          />
        )}
        {npc === "craig" && (
          <CloseButtonPanel
            onClose={closeModal}
            bumpkinParts={NPC_WEARABLES.craig}
          >
            <div className="p-2">
              <p className="mb-2">{t("npc.Modal.Craig")}</p>
              <p className="mb-2">{t("npc.Modal.Craig.one")}</p>
            </div>
          </CloseButtonPanel>
        )}
        {npc === "garbo" && (
          <CloseButtonPanel
            onClose={closeModal}
            bumpkinParts={NPC_WEARABLES.garbo}
            container={OuterPanel}
          >
            <GarbageCollectorModal />
          </CloseButtonPanel>
        )}
        {npc === "billy" && <PortalChooser onClose={closeModal} />}
        {npc === "cluck e cheese" && (
          <CloseButtonPanel
            onClose={closeModal}
            bumpkinParts={NPC_WEARABLES["cluck e cheese"]}
          >
            <CropsAndChickens onClose={closeModal} />
          </CloseButtonPanel>
        )}
        {npc === "jafar" && <TreasureShop onClose={closeModal} />}
        {npc === "gabi" && (
          <CloseButtonPanel
            onClose={closeModal}
            bumpkinParts={NPC_WEARABLES.gabi}
          >
            <div className="p-2">
              <p className="mb-2">{t("npc.Modal.Gabi")}</p>
              <p className="mb-2">{t("npc.Modal.Gabi.one")}</p>
            </div>
          </CloseButtonPanel>
        )}
        {npc === "birdie" && <Birdie onClose={closeModal} />}
        {/* Delivery NPC's */}
        {npc === "pumpkin' pete" && (
          <DeliveryPanel npc={npc} onClose={closeModal} />
        )}
        {npc === "blacksmith" && (
          <DeliveryPanel npc={npc} onClose={closeModal} />
        )}
        {npc === "peggy" && <DeliveryPanel npc={npc} onClose={closeModal} />}
        {npc === "raven" && <DeliveryPanel npc={npc} onClose={closeModal} />}
        {npc === "victoria" && <DeliveryPanel npc={npc} onClose={closeModal} />}
        {npc === "jester" && <DeliveryPanel npc={npc} onClose={closeModal} />}
        {npc === "gambit" && <DeliveryPanel npc={npc} onClose={closeModal} />}
        {npc === "tywin" && <DeliveryPanel npc={npc} onClose={closeModal} />}
        {npc === "grimbly" && <DeliveryPanel npc={npc} onClose={closeModal} />}
        {npc === "grimtooth" && (
          <DeliveryPanel npc={npc} onClose={closeModal} />
        )}
        {npc === "bert" && <DeliveryPanel npc={npc} onClose={closeModal} />}
        {npc === "timmy" && <DeliveryPanel npc={npc} onClose={closeModal} />}
        {npc === "old salty" && (
          <DeliveryPanel npc={npc} onClose={closeModal} />
        )}
        {npc === "betty" && <DeliveryPanel npc={npc} onClose={closeModal} />}
        {npc === "cornwell" && <DeliveryPanel npc={npc} onClose={closeModal} />}
        {npc === "corale" && <DeliveryPanel npc={npc} onClose={closeModal} />}
        {npc === "miranda" && <DeliveryPanel npc={npc} onClose={closeModal} />}
        {npc === "finn" && <Finn onClose={closeModal} />}
        {npc === "tango" && <DeliveryPanel npc={npc} onClose={closeModal} />}
        {npc === "finley" && <DeliveryPanel npc={npc} onClose={closeModal} />}
        {npc === "mayor" && <Mayor onClose={closeModal} />}
        {npc === "guria" && <DeliveryPanel npc={npc} onClose={closeModal} />}
        {npc === "goblet" && (
          <CloseButtonPanel
            onClose={closeModal}
            bumpkinParts={NPC_WEARABLES.goblet}
            container={OuterPanel}
          >
            <IncineratorModal />
          </CloseButtonPanel>
        )}
        {npc === "gordo" && <DeliveryPanel npc={npc} onClose={closeModal} />}
        {/* Kingdom NPCs */}
        {npc === "barlow" && (
          <JoinFactionModal npc={npc} onClose={closeModal} />
        )}
        {npc === "graxle" && (
          <JoinFactionModal npc={npc} onClose={closeModal} />
        )}
        {npc === "nyx" && <JoinFactionModal npc={npc} onClose={closeModal} />}
        {npc === "reginald" && (
          <JoinFactionModal npc={npc} onClose={closeModal} />
        )}
        {/* Emblem Traders */}
        {npc === "glinteye" && (
          <EmblemsTrading onClose={closeModal} emblem="Goblin Emblem" />
        )}
        {npc === "solara" && (
          <EmblemsTrading onClose={closeModal} emblem="Sunflorian Emblem" />
        )}
        {npc === "dusk" && (
          <EmblemsTrading onClose={closeModal} emblem="Nightshade Emblem" />
        )}
        {npc === "haymitch" && (
          <EmblemsTrading onClose={closeModal} emblem="Bumpkin Emblem" />
        )}
        {npc === "chef ebon" && (
          <FactionKitchenPanel bumpkinParts={NPC_WEARABLES["chef ebon"]} />
        )}
        {npc === "chef tuck" && (
          <FactionKitchenPanel bumpkinParts={NPC_WEARABLES["chef tuck"]} />
        )}
        {npc === "chef maple" && (
          <FactionKitchenPanel bumpkinParts={NPC_WEARABLES["chef maple"]} />
        )}
        {npc === "chef lumen" && (
          <FactionKitchenPanel bumpkinParts={NPC_WEARABLES["chef lumen"]} />
        )}
        {npc === "eldric" && <FactionShop onClose={closeModal} />}
        {npc === "murmur" && <SecretMinigamesHubModal onClose={closeModal} />}
        {npc === "pet" && <FactionPetPanel onClose={closeModal} />}

        {npc === "Slime Jim" && (
          <SpeakingModal
            onClose={closeModal}
            bumpkinParts={NPC_WEARABLES["Slime Jim"]}
            message={[
              {
                text: translate("npc.Modal.slimeJim"),
              },
            ]}
          />
        )}
        {npc === "Slime Joe" && (
          <SpeakingModal
            onClose={closeModal}
            bumpkinParts={NPC_WEARABLES["Slime Joe"]}
            message={[
              {
                text: translate("npc.Modal.slimeJoe"),
              },
            ]}
          />
        )}

        {npc === "santa" && (
          <Holiday2026Gift npc="santa" onClose={closeModal} />
        )}
        {npc === "Frosty Jim" && (
          <SpeakingModal
            onClose={closeModal}
            bumpkinParts={NPC_WEARABLES["Frosty Jim"]}
            message={[
              { text: translate("npc.Modal.frostyJim.one") },
              { text: translate("npc.Modal.frostyJim.two") },
            ]}
          />
        )}
        {npc === "Nutcracker Joe" && (
          <SpeakingModal
            onClose={closeModal}
            bumpkinParts={NPC_WEARABLES["Nutcracker Joe"]}
            message={[
              { text: translate("npc.Modal.nutcrackerJoe.one") },
              { text: translate("npc.Modal.nutcrackerJoe.two") },
            ]}
          />
        )}

        {npc === "Vampire Jim" && (
          <HalloweenGift npc="Vampire Jim" onClose={closeModal} />
        )}
        {npc === "Skelly Joe" && (
          <SpeakingModal
            onClose={closeModal}
            bumpkinParts={NPC_WEARABLES["Skelly Joe"]}
            message={[
              {
                text: translate("npc.Modal.skellyJoe"),
              },
            ]}
          />
        )}
      </Modal>

      {npc === "hammerin harry" && (
        <AuctionHouseModal
          closeModal={closeModal}
          id={id}
          isOpen={npc === "hammerin harry"}
        />
      )}
    </>
  );
};
