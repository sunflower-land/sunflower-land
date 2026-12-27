import React, { useContext } from "react";
import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { twitterOAuth } from "features/auth/actions/oauth";
import { type ErrorCode, ERRORS } from "lib/errors";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { useSelector } from "@xstate/react";

const _oauthNonce = (state: MachineState) => state.context.oauthNonce;
const _username = (state: MachineState) =>
  state.context.state.twitter?.username ?? "";

interface Props {
  errorCode: ErrorCode;
}

export const TwitterShowcaseError: React.FC<Props> = ({ errorCode }) => {
  const { gameService } = useContext(Context);
  const oauthNonce = useSelector(gameService, _oauthNonce);
  const username = useSelector(gameService, _username);
  const { t } = useAppTranslation();

  const needsRelink = errorCode === ERRORS.TWITTER_POST_RELINK_REQUIRED;

  let message = t("community.showcase.error.invalidUrl");
  if (errorCode === ERRORS.TWITTER_NOT_CONNECTED) {
    message = t("community.showcase.error.notConnected");
  } else if (errorCode === ERRORS.TWITTER_ALREADY_SHOWCASED) {
    message = t("community.showcase.error.alreadyShowcased");
  } else if (needsRelink) {
    message = t("posting.twitter.relink", { username });
  }

  return (
    <div className="flex flex-col p-1">
      <Label type="danger" className="mb-2">
        {t(
          needsRelink
            ? "posting.twitter.failed"
            : "community.showcase.error.title",
        )}
      </Label>
      <p className="text-sm mb-3">{message}</p>
      <div className="flex gap-1">
        <Button onClick={() => gameService.send({ type: "CONTINUE" })}>
          {t("continue")}
        </Button>
        {needsRelink && (
          <Button onClick={() => twitterOAuth({ nonce: oauthNonce })}>
            {t("community.official.reconnectX")}
          </Button>
        )}
      </div>
    </div>
  );
};
