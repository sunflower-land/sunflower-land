import { useContext, useEffect } from "react";
import { useSelector } from "@xstate/react";

import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import {
  getCollectibleExpiry,
  getCollectiblesAcrossLocations,
  isTemporaryCollectible,
  type TemporaryCollectibleName,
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
  active = true,
}: {
  name: CollectibleName;
  id: string;
  kind: "expired" | "used";
  onClose: () => void;
  /** False while the host is hidden: only an open modal closes itself. */
  active?: boolean;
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
    if (settled && active) onClose();
  }, [settled, active, onClose]);
};

/**
 * [ObsidianShrine.tsx / TimeWarpTotem.tsx ...] an active booster's detail
 * view lives inside its component, which swaps to the expired branch the
 * second it runs out (or unmounts if removed). Close the Phaser host then.
 */
export const useCloseWhenExpired = ({
  name,
  id,
  onClose,
  active = true,
}: {
  name: TemporaryCollectibleName;
  id: string;
  onClose: () => void;
  /** False while the host is hidden: only an open modal closes itself. */
  active?: boolean;
}) => {
  const { gameService } = useContext(Context);
  const expiresAt = useSelector(gameService, (state: MachineState) => {
    const placed = getCollectiblesAcrossLocations(
      state.context.state,
      name,
    ).find((collectible) => collectible.id === id);
    return placed ? getCollectibleExpiry({ name, collectible: placed }) : 0;
  });
  const now = useNow({ live: active, autoEndAt: expiresAt });
  const expired = expiresAt <= now;

  useEffect(() => {
    if (expired && active) onClose();
  }, [expired, active, onClose]);
};
