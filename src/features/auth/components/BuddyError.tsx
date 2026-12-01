import React, { useContext } from "react";
import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { type ErrorCode, ERRORS } from "lib/errors";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import type { TranslationKeys } from "lib/i18n/dictionaries/types";
import { Context } from "features/game/GameProvider";

const MESSAGES: Partial<Record<ErrorCode, TranslationKeys>> = {
  [ERRORS.BUDDY_NOT_AVAILABLE]: "buddy.error.notAvailable",
  [ERRORS.BUDDY_REQUEST_EXISTS]: "buddy.error.requestExists",
  [ERRORS.BUDDY_REQUEST_NOT_FOUND]: "buddy.error.requestNotFound",
  [ERRORS.BUDDY_SLOTS_FULL]: "buddy.error.slotsFull",
};

/** Shown when the other player's farm has changed since it was loaded. */
export const BuddyError: React.FC<{ errorCode: ErrorCode }> = ({
  errorCode,
}) => {
  const { gameService } = useContext(Context);
  const { t } = useAppTranslation();

  return (
    <div className="flex flex-col p-1">
      <Label type="danger" className="mb-2">
        {t("buddies")}
      </Label>
      <p className="text-sm mb-3">
        {t(MESSAGES[errorCode] ?? "buddy.error.notAvailable")}
      </p>
      <Button onClick={() => gameService.send("CONTINUE")}>
        {t("continue")}
      </Button>
    </div>
  );
};
