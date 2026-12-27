import Decimal from "decimal.js-light";
import { formatUnits } from "viem";

import type { Inventory, InventoryItemName } from "features/game/types/game";
import { KNOWN_IDS } from "features/game/types";
import { getItemUnit } from "features/game/lib/conversion";
import { Context } from "features/game/GameProvider";
import { useContext } from "react";
import type { MachineState } from "features/game/lib/gameMachine";
import { useSelector } from "@xstate/react";

export function balancesToInventory(balances: Array<any>) {
  const names = Object.keys(KNOWN_IDS) as InventoryItemName[];

  const reduced = balances.reduce(
    (items: Inventory, balance: string, index: number) => {
      const unit = getItemUnit(names[index]);
      const value = new Decimal(
        formatUnits(BigInt(balance), unit === "ether" ? 18 : 0),
      );

      if (value.equals(0)) {
        return items;
      }

      return { ...items, [names[index]]: value };
    },
    {} as Inventory,
  );

  return reduced;
}

const _isVisiting = (state: MachineState) =>
  state.context.visitorId !== undefined;

const _visitedFarmId = (state: MachineState) =>
  state.context.visitorId ? state.context.farmId : undefined;

export const useVisiting = () => {
  const { gameService } = useContext(Context);
  const isVisiting = useSelector(gameService, _isVisiting);
  const visitedFarmId = useSelector(gameService, _visitedFarmId);

  return { isVisiting, visitedFarmId };
};
