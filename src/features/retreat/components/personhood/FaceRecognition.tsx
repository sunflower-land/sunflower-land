import React, { useContext, useState } from "react";
import "./amplifyStyles.css";

import { FaceLivenessDetectorCore } from "@aws-amplify/ui-react-liveness";
import { useSelector } from "@xstate/react";
import * as AuthProvider from "features/auth/lib/Provider";
import { useGame } from "features/game/GameProvider";
import { Button } from "components/ui/Button";
import { useCountdown } from "lib/utils/hooks/useCountdown";
import { TimerDisplay } from "../auctioneer/AuctionDetails";
import type { TranslationKeys } from "lib/i18n/dictionaries/types";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import type { FaceRecognitionEvent, GameState } from "features/game/types/game";
import { Label } from "components/ui/Label";
import { SUNNYSIDE } from "assets/sunnyside";
import {
  faceCooldownUntil,
  getFaceRecognitionAttemptsLeft,
  isFaceVerified,
} from "./lib/faceRecognition";
import { isMobile } from "mobile-device-detect";
import { HudContainer } from "components/ui/HudContainer";
import { secondsToString } from "lib/utils/time";
import { InstallAppModal } from "features/island/hud/components/settings-menu/general-settings/InstallAppModal";
import { useNow } from "lib/utils/hooks/useNow";
import type { AuthMachineState } from "features/auth/lib/authMachine";

const _authMachineState = (state: AuthMachineState) => state;

// Text keys embedded in the liveness detector
const TRANSLATION_KEYS: TranslationKeys[] = [
  "errorLabelText",
  "connectionTimeoutHeaderText",
  "connectionTimeoutMessageText",
  "timeoutHeaderText",
  "timeoutMessageText",
  "faceDistanceHeaderText",
  "faceDistanceMessageText",
  "multipleFacesHeaderText",
  "multipleFacesMessageText",
  "clientHeaderText",
  "clientMessageText",
  "serverHeaderText",
  "serverMessageText",
  "landscapeHeaderText",
  "landscapeMessageText",
  "portraitMessageText",
  "tryAgainText",
  "cameraMinSpecificationsHeadingText",
  "cameraMinSpecificationsMessageText",
  "cameraNotFoundHeadingText",
  "cameraNotFoundMessageText",
  "a11yVideoLabelText",
  "cancelLivenessCheckText",
  "goodFitCaptionText",
  "goodFitAltText",
  "hintCenterFaceText",
  "hintCenterFaceInstructionText",
  "hintFaceOffCenterText",
  "hintMoveFaceFrontOfCameraText",
  "hintTooManyFacesText",
  "hintFaceDetectedText",
  "hintCanNotIdentifyText",
  "hintTooCloseText",
  "hintTooFarText",
  "hintConnectingText",
  "hintVerifyingText",
  "hintCheckCompleteText",
  "hintIlluminationTooBrightText",
  "hintIlluminationTooDarkText",
  "hintIlluminationNormalText",
  "hintHoldFaceForFreshnessText",
  "hintMatchIndicatorText",
  "photosensitivityWarningBodyText",
  "photosensitivityWarningHeadingText",
  "photosensitivityWarningInfoText",
  "photosensitivityWarningLabelText",
  "photosensitivyWarningBodyText",
  "photosensitivyWarningHeadingText",
  "photosensitivyWarningInfoText",
  "photosensitivyWarningLabelText",
  "retryCameraPermissionsText",
  "recordingIndicatorText",
  "startScreenBeginCheckText",
  "tooFarCaptionText",
  "tooFarAltText",
  "waitingCameraPermissionText",
];

type ScanErrorText = { heading: TranslationKeys; message: TranslationKeys };

const SERVER_ERROR_TEXT: ScanErrorText = {
  heading: "serverHeaderText",
  message: "serverMessageText",
};

// Errors that end the session. Camera errors are not listed: they happen before
// the session is used, and the detector's own screen lets the player retry.
const SCAN_ERROR_TEXT: Record<string, ScanErrorText> = {
  CONNECTION_TIMEOUT: {
    heading: "connectionTimeoutHeaderText",
    message: "connectionTimeoutMessageText",
  },
  TIMEOUT: { heading: "timeoutHeaderText", message: "timeoutMessageText" },
  RUNTIME_ERROR: { heading: "clientHeaderText", message: "clientMessageText" },
  FACE_DISTANCE_ERROR: {
    heading: "faceDistanceHeaderText",
    message: "faceDistanceMessageText",
  },
  MULTIPLE_FACES_ERROR: {
    heading: "multipleFacesHeaderText",
    message: "multipleFacesMessageText",
  },
  MOBILE_LANDSCAPE_ERROR: {
    heading: "landscapeHeaderText",
    message: "landscapeMessageText",
  },
};

const CAMERA_ERRORS = [
  "CAMERA_ACCESS_ERROR",
  "CAMERA_FRAMERATE_ERROR",
  "DEFAULT_CAMERA_NOT_FOUND_ERROR",
];

export const FaceRecognition: React.FC<{ skipIntro?: boolean }> = ({
  skipIntro = false,
}) => {
  const { authService } = useContext(AuthProvider.Context);
  const authState = useSelector(authService, _authMachineState);

  const [showIntro, setShowIntro] = useState(!skipIntro);
  const [showMobileInstall, setShowMobileInstall] = useState(false);
  const [scanError, setScanError] = useState<{
    sessionId: string;
    state: string;
  }>();
  const { t } = useAppTranslation();

  const now = useNow({ live: true });

  const { gameState, gameService } = useGame();

  const { faceRecognition } = gameState.context.state;

  const expiresAt =
    faceRecognition?.session?.createdAt &&
    faceRecognition?.session.createdAt + 3 * 60 * 1000;
  const expires = useCountdown(expiresAt ?? 0);

  const handleAnalysisComplete = async () => {
    // Go off to the server and check the session ID if it has completed
    gameService.send({
      type: "faceRecognition.completed",
      effect: {
        type: "faceRecognition.completed",
      },
      authToken: authState.context.user.rawToken as string,
    });
  };

  const start = () => {
    gameService.send({
      type: "faceRecognition.started",
      effect: {
        type: "faceRecognition.started",
      },
      authToken: authState.context.user.rawToken as string,
    });
  };

  if (showMobileInstall) {
    return <InstallAppModal />;
  }

  if (showIntro) {
    return (
      <>
        <div className="p-2">
          <Label type="info" icon={SUNNYSIDE.icons.search} className="mb-1">
            {t("faceRecognition.label")}
          </Label>
          <p className="text-sm mb-2">{t("faceRecognition.introText")}</p>
          <Label type="warning" className="mb-1">
            {t("faceRecognition.introWarning")}
          </Label>
        </div>
        <Button onClick={() => setShowIntro(false)}>
          {t("faceRecognition.startButton")}
        </Button>
      </>
    );
  }

  if (!faceRecognition?.session) {
    if (faceRecognition?.history.length) {
      const lastAttempt =
        faceRecognition.history[faceRecognition.history.length - 1];

      const cooldownUntil = faceCooldownUntil({
        game: gameState.context.state,
        now,
      });

      const isOnCooldown = now < cooldownUntil;

      // Already verified - only a soft banned player needs to scan again
      const canTryAgain =
        !isFaceVerified({ game: gameState.context.state }) ||
        gameState.context.state.ban.status === "investigating";

      return (
        <div>
          <RecognitionAttempt
            game={gameState.context.state}
            event={lastAttempt}
          />
          {canTryAgain && (
            <Button disabled={isOnCooldown} onClick={start}>
              {t("faceRecognition.tryAgain")}
            </Button>
          )}
        </div>
      );
    }

    return (
      <>
        <Label type="info">{t("photosensitivityWarningHeadingText")}</Label>
        <p className="my-1 ml-2">{t("photosensitivityWarningBodyText")}</p>
        <p className="my-2 ml-2">{t("photosensitivityWarningInfoText")}</p>
        <Button className="mt-1" onClick={start}>
          {t("continue")}
        </Button>
      </>
    );
  }

  // Has expired (after 3 minutes)
  if (faceRecognition.session.createdAt + 3 * 60 * 1000 < now) {
    return (
      <div>
        <Label type="danger">{t("faceRecognition.expiredTitle")}</Label>
        <p className="text-sm my-2 ml-1">
          {t("faceRecognition.expiredDescription")}
        </p>
        <Button onClick={start}>{t("faceRecognition.retryButton")}</Button>
      </div>
    );
  }

  const { id: sessionId, token } = faceRecognition.session;

  // A session can only be used once, so retrying means closing this one first
  if (scanError?.sessionId === sessionId) {
    const { heading, message } =
      SCAN_ERROR_TEXT[scanError.state] ?? SERVER_ERROR_TEXT;

    return (
      <div>
        <Label type="danger">{t(heading)}</Label>
        <p className="text-sm my-2 ml-1">{t(message)}</p>
        <Button onClick={handleAnalysisComplete}>{t("tryAgainText")}</Button>
      </div>
    );
  }

  return (
    <div>
      <TimerDisplay time={expires} />

      {isMobile && (
        <HudContainer zIndex={"z-[100]"}>
          <div id="timer" className="absolute top-2 left-2">
            <TimerDisplay time={expires} />
          </div>
          <img
            src={SUNNYSIDE.icons.close}
            className="absolute top-2 right-2 w-8"
            onClick={() => {
              // Check the analysis in case of timeout or error
              handleAnalysisComplete();
              // Back to beginning
              setShowIntro(true);
            }}
          />
        </HudContainer>
      )}

      {/* https://ui.docs.amplify.aws/react/connected-components/liveness/customization */}
      <FaceLivenessDetectorCore
        sessionId={sessionId}
        region="us-east-1"
        onAnalysisComplete={handleAnalysisComplete}
        // Never throw here: it stops the detector from leaving the camera view
        onError={({ state, error }) => {
          // oxlint-disable-next-line no-console
          console.error("Face recognition error", state, error?.name);

          if (!CAMERA_ERRORS.includes(state)) {
            setScanError({ sessionId, state });
          }
        }}
        displayText={TRANSLATION_KEYS.reduce(
          (acc, key) => {
            acc[key] = t(key);
            return acc;
          },
          {} as Record<TranslationKeys, string>,
        )}
        disableStartScreen
        config={{
          credentialProvider: async () => {
            await new Promise((r) => setTimeout(r, 1000));

            // Decode base 64 encoded token
            const credentials = JSON.parse(atob(token));

            return {
              accessKeyId: credentials!.accessKeyId,
              secretAccessKey: credentials!.secretAccessKey,
              sessionToken: credentials!.sessionToken,
              expiration: new Date(credentials!.expiration),
            };
          },
        }}
      />

      {!isMobile && (
        <div className="my-2 text-center">
          <span className="text-xs my-1 mr-2">
            {t("faceRecognition.mobile")}
          </span>
          <span
            className="text-xs my-1 underline cursor-pointer"
            onClick={() => setShowMobileInstall(true)}
          >
            {t("faceRecognition.mobile.two")}
          </span>
        </div>
      )}
    </div>
  );
};

export const FaceRecognitionSettings: React.FC = () => {
  return (
    <div>
      <FaceRecognition />
    </div>
  );
};

export const RecognitionAttempt: React.FC<{
  game: GameState;
  event: FaceRecognitionEvent;
}> = ({ game, event }) => {
  const { t } = useAppTranslation();

  const now = useNow({ live: true });

  if (event.event === "succeeded") {
    return (
      <div>
        <Label type="success" className="my-2">
          {t("faceRecognition.successTitle")}
        </Label>
        <p className="text-sm my-2 ml-1">
          {t("faceRecognition.successDescription")}
        </p>
      </div>
    );
  }

  const cooldownUntil = faceCooldownUntil({ game, now });
  const isOnCooldown = now < cooldownUntil;

  if (isOnCooldown) {
    return (
      <div>
        <div className="flex justify-between">
          <Label type="danger" className="my-2">
            {t("faceRecognition.cooldownTitle")}
          </Label>
          <Label type="info" className="my-2">
            {secondsToString((cooldownUntil - now) / 1000, {
              length: "medium",
            })}
          </Label>
        </div>
        <p className="text-sm my-2 ml-1">
          {t("faceRecognition.cooldownDescription")}
        </p>
      </div>
    );
  }

  const attemptsLeft = getFaceRecognitionAttemptsLeft({
    game,
    now,
  });

  if (event.event === "duplicate") {
    return (
      <div>
        <div className="flex justify-between">
          <Label type="danger" className="my-2">
            {t("faceRecognition.duplicateTitle")}
          </Label>
          <Label type="info" className="my-2">
            {t("faceRecognition.attemptsLeft", {
              attempts: attemptsLeft,
            })}
          </Label>
        </div>
        <p className="text-sm my-2 ml-1">
          {t("faceRecognition.duplicateDescription")}
        </p>
      </div>
    );
  }

  if (event.event === "failed") {
    return (
      <div>
        <div className="flex justify-between">
          <Label type="danger" className="my-2">
            {t("faceRecognition.failedTitle")}
          </Label>
          <Label type="info" className="my-2">
            {t("faceRecognition.attemptsLeft", {
              attempts: attemptsLeft,
            })}
          </Label>
        </div>
        <p className="text-sm my-2 ml-1">
          {t("faceRecognition.failedDescription")}
        </p>
      </div>
    );
  }

  return null;
};
