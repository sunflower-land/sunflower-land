import React, { useContext } from "react";
import Decimal from "decimal.js-light";

import { SUNNYSIDE } from "assets/sunnyside";
import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { RequirementLabel } from "components/ui/RequirementsLabel";
import { Context } from "features/game/GameProvider";
import { getArchiveOrders } from "features/game/types/archive";
import type { GameState } from "features/game/types/game";
import { NPCIcon } from "features/island/bumpkin/components/NPC";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { NPC_WEARABLES } from "lib/npcs";
import { getKeys } from "lib/object";
import { useNow } from "lib/utils/hooks/useNow";
import { secondsTillReset } from "lib/utils/time";
import { RefreshLabel } from "./RefreshLabel";

/**
 * Today's archive orders. `onDeliver` is only passed at the NPC: the delivery
 * board shows the request, the delivery itself happens on the island.
 */
export const ArchiveOrders: React.FC<{
  state: GameState;
  canDeliver?: boolean;
}> = ({ state, canDeliver = false }) => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();
  const now = useNow({ live: true });

  return (
    <>
      <div className="px-1">
        <RefreshLabel seconds={secondsTillReset(now)} />
      </div>
      {getArchiveOrders(now).map((order) => {
        const isCompleted = !!state.archive?.deliveredAt?.[order.id];
        const items = getKeys(order.items);
        const hasItems = items.every((name) =>
          (state.inventory[name] ?? new Decimal(0)).gte(order.items[name] ?? 0),
        );

        return (
          <div key={order.id} className="p-1">
            <div className="flex items-center gap-2">
              {!canDeliver && <NPCIcon parts={NPC_WEARABLES.archie} />}
              <div className="flex flex-1 flex-wrap gap-2">
                {isCompleted && (
                  <Label type="success" icon={SUNNYSIDE.icons.confirm}>
                    {t("completed")}
                  </Label>
                )}
                {!isCompleted &&
                  items.map((name) => (
                    <RequirementLabel
                      key={name}
                      type="item"
                      item={name}
                      balance={state.inventory[name] ?? new Decimal(0)}
                      requirement={new Decimal(order.items[name] ?? 0)}
                      showLabel
                    />
                  ))}
              </div>
              <RequirementLabel
                type="sellForItem"
                item="Archive Ticket"
                requirement={order.tickets}
              />
            </div>
            {canDeliver && isCompleted && (
              <p className="text-xs mt-1">{t("archive.npc.completed")}</p>
            )}
            {canDeliver && !isCompleted && (
              <Button
                className="mt-2"
                disabled={!hasItems}
                onClick={() =>
                  gameService.send({
                    type: "archiveOrder.delivered",
                    id: order.id,
                  })
                }
              >
                {t("deliver")}
              </Button>
            )}
          </div>
        );
      })}
    </>
  );
};
