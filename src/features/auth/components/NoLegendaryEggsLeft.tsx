import React, { useContext } from "react";
import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { Context } from "features/game/GameProvider";
import { useAppTranslation } from "lib/i18n/useAppTranslations";

export const NoLegendaryEggsLeft: React.FC = () => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-col p-2">
        <Label type="danger" className="mb-2">
          {t("legendaryEgg.noneLeft")}
        </Label>

        <p className="text-sm">{t("legendaryEgg.noneLeft.description")}</p>
      </div>
      <Button onClick={() => gameService.send({ type: "CONTINUE" })}>
        {t("continue")}
      </Button>
    </div>
  );
};
