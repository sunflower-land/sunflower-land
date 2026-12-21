import React, { useContext, useEffect } from "react";

import { useSelector } from "@xstate/react";
import { Modal } from "components/ui/Modal";
import { Panel } from "components/ui/Panel";
import { Button } from "components/ui/Button";

import { PortalContext } from "./lib/PortalProvider";
import { Label } from "components/ui/Label";

import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { PortalExampleHUD } from "./components/PortalExampleHUD";
import { PortalExamplePhaser } from "./PortalExamplePhaser";

import { authorisePortal } from "../lib/portalUtil";
import type { PortalMachineState } from "./lib/portalMachine";
import { Loading } from "features/auth/components";
import { CONFIG } from "lib/config";
import { getFont } from "../actions/loadPortal";
import { changeFont } from "lib/utils/fonts";

const _gameState = (state: PortalMachineState) => state.context.state;

/**
 * A Portal Example which demonstrates basic state management
 */
export const PortalExample: React.FC = () => {
  const { portalService } = useContext(PortalContext);
  const portalState = useSelector(portalService, (s) => s);
  const { t } = useAppTranslation();

  const gameState = useSelector(portalService, _gameState);

  useEffect(() => {
    // The ?language= param is applied at boot (lib/i18n), before the portal's
    // modules load.

    // load font from query params
    const font = getFont();
    changeFont(font);
  }, []);

  if (portalState.matches("error")) {
    return (
      <Modal show>
        <Panel>
          <div className="p-2">
            <Label type="danger">{t("error")}</Label>
            <span className="text-sm my-2">{t("error.wentWrong")}</span>
          </div>
          <Button onClick={() => portalService.send({ type: "RETRY" })}>
            {t("retry")}
          </Button>
        </Panel>
      </Modal>
    );
  }

  if (portalState.matches("unauthorised")) {
    return (
      <Modal show>
        <Panel>
          <div className="p-2">
            <Label type="danger">{t("error")}</Label>
            <span className="text-sm my-2">{t("session.expired")}</span>
          </div>
          <Button onClick={authorisePortal}>{t("welcome.login")}</Button>
        </Panel>
      </Modal>
    );
  }

  if (portalState.matches("loading")) {
    return (
      <Modal show>
        <Panel>
          <Loading />
          <span className="text-xs">
            {`${t("last.updated")}:${CONFIG.CLIENT_VERSION}`}
          </span>
        </Panel>
      </Modal>
    );
  }

  return (
    <div>
      {gameState && (
        <>
          <PortalExampleHUD />
          <PortalExamplePhaser />
        </>
      )}
    </div>
  );
};
