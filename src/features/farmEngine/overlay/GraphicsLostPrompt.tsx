import React, { useSyncExternalStore } from "react";
import { Modal } from "components/ui/Modal";
import { Button } from "components/ui/Button";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { graphicsLost } from "../core/webglContext";

/**
 * Shown when the browser took the game's WebGL context away and never gave
 * it back (a GPU process crash or driver reset): the canvas stays black
 * until the page reloads [core/webglContext.ts].
 */
export const GraphicsLostPrompt: React.FC = () => {
  const { t } = useAppTranslation();
  const lost = useSyncExternalStore(graphicsLost.subscribe, graphicsLost.get);

  return (
    <Modal show={lost} backdrop="static">
      <CloseButtonPanel title={t("graphicsLost.title")}>
        <p className="text-sm p-2">{t("graphicsLost.description")}</p>
        <Button onClick={() => window.location.reload()}>{t("reload")}</Button>
      </CloseButtonPanel>
    </Modal>
  );
};
