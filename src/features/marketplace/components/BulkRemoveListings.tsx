import React, { useContext } from "react";
import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { Panel } from "components/ui/Panel";
import { Context } from "features/game/GameProvider";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { playActionSound } from "lib/utils/actionSounds";

interface Props {
  ids: string[];
  authToken: string;
  type: "listings" | "offers";
  onClose: () => void;
}

export const BulkRemoveTrades: React.FC<Props> = ({
  onClose,
  authToken,
  ids,
  type,
}) => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);

  const confirm = () => {
    if (type === "listings") {
      gameService.send({
        type: "marketplace.bulkListingsCancelled",
        effect: {
          type: "marketplace.bulkListingsCancelled",
          ids,
        },
        authToken,
      });
    } else {
      gameService.send({
        type: "marketplace.bulkOffersCancelled",
        effect: {
          type: "marketplace.bulkOffersCancelled",
          ids,
        },
        authToken,
      });
    }

    const pending =
      type === "listings"
        ? "marketplaceBulkListingsCancelling"
        : "marketplaceBulkOffersCancelling";
    const sub = gameService.subscribe((state) => {
      if (state.matches(pending)) return;
      sub.unsubscribe();
      if (state.matches(`${pending}Success`)) {
        playActionSound(type === "listings" ? "pickup_item" : "coins_gain");
      }
    });

    onClose();
  };

  return (
    <Panel>
      <div className="p-2">
        <Label type="danger" className="mb-2">
          {t("marketplace.bulkCancel.label", { type })}
        </Label>
        <p className="text-sm mb-2">
          {t("marketplace.bulkCancel.areYouSure", { type })}
        </p>
      </div>
      <div className="flex">
        <Button className="mr-1" onClick={onClose}>
          {t("no")}
        </Button>
        <Button onClick={confirm}>{t("yes")}</Button>
      </div>
    </Panel>
  );
};
