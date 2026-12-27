import React, { useContext } from "react";

import { Label } from "components/ui/Label";
import { getBudBuffs } from "features/game/types/budBuffs";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import * as AuthProvider from "features/auth/lib/Provider";
import { useSelector } from "@xstate/react";
import useSWR from "swr";
import { loadTradeable } from "features/marketplace/actions/loadTradeable";
import { formatNumber } from "lib/utils/formatNumber";
import type { AuthMachineState } from "features/auth/lib/authMachine";
const _rawToken = (state: AuthMachineState) => state.context.user.rawToken;

export const BudDetailPopoverTradeDetails = ({ id }: { id: number }) => {
  const { t } = useAppTranslation();

  const { authService } = useContext(AuthProvider.Context);
  const rawToken = useSelector(authService, _rawToken);

  const { data: tradeable, error } = useSWR(
    ["collectibles", id, rawToken],
    ([, id, token]) =>
      loadTradeable({
        type: "buds",
        id: Number(id),
        token: token as string,
      }),
    { dedupingInterval: 60_000 }, // only refresh every minute
  );

  if (!tradeable || error || !tradeable.isActive) return null;

  return (
    <div className="flex flex-col gap-1">
      {tradeable.floor !== 0 && (
        <Label type="transparent" className="text-xs -ml-1">
          <span>{`${t("marketplace.price", { price: formatNumber(tradeable.floor, { decimalPlaces: 2 }) })} FLOWER`}</span>
        </Label>
      )}
      {tradeable.supply !== undefined && tradeable.supply > 0 && (
        <Label type="transparent" className="text-xs">
          <span className="text-xs -ml-1">
            {t("marketplace.supply", {
              supply: formatNumber(tradeable.supply, { decimalPlaces: 0 }),
            })}
          </span>
        </Label>
      )}
    </div>
  );
};

export const BudDetailPopoverBuffs = ({ id }: { id: number }) => {
  const buffs = getBudBuffs(id);

  if (!buffs) return null;

  return (
    <div className="flex flex-col gap-3">
      {buffs.map(
        ({ boostTypeIcon, boostedItemIcon, shortDescription }, index) => (
          <Label
            key={index}
            type="transparent"
            icon={boostTypeIcon}
            secondaryIcon={boostedItemIcon}
            className="mx-2"
          >
            <span>{shortDescription}</span>
          </Label>
        ),
      )}
    </div>
  );
};
