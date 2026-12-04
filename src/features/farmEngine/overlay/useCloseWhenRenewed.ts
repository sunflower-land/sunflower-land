import { useContext, useEffect } from "react";
import { useSelector } from "@xstate/react";

import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import {
  getCollectibleExpiry,
  getCollectiblesAcrossLocations,
  isTemporaryCollectible,
} from "features/game/lib/collectibleBuilt";
import type { CollectibleName } from "features/game/types/craftables";
import { useNow } from "lib/utils/hooks/useNow";

/**
 * The DOM renew modals live inside the expired/spent collectible's own
 * component [PetShrine.tsx / TimeWarpTotem.tsx / WeatherProtection.tsx], so
 * they unmount the moment a renew or remove lands: the item is no longer
 * expired, or no longer placed. The Phaser hosts outlive the item, so they
 * close on the same condition here.
 *
 * - "expired": closes once the item is gone or expires after the moment the
 *   modal opened (a renew restarts its clock).
 * - "used": a weather shield; closes once the item is gone or no longer used.
 */
export const useCloseWhenRenewed = ({
  name,
  id,
  kind,
  onClose,
}: {
  name: CollectibleName;
  id: string;
  kind: "expired" | "used";
  onClose: () => void;
}) => {
  const { gameService } = useContext(Context);
  // When the modal opened: the expired item's expiry is at or before this.
  const openedAt = useNow();

  const settled = useSelector(gameService, (state: MachineState) => {
    const placed = getCollectiblesAcrossLocations(
      state.context.state,
      name,
    ).find((collectible) => collectible.id === id);
    if (!placed) return true;
    if (kind === "used") return !(placed as { used?: boolean }).used;
    if (!isTemporaryCollectible(name)) return false;
    return getCollectibleExpiry({ name, collectible: placed }) > openedAt;
  });

  useEffect(() => {
    if (settled) onClose();
  }, [settled, onClose]);
};
