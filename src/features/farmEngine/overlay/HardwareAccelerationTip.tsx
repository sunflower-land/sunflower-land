import React, { useEffect, useState } from "react";
import { Modal } from "components/ui/Modal";
import { Button } from "components/ui/Button";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { gpuInfo } from "lib/utils/renderDiagnostics";

const SEEN_KEY = "hardwareAccelerationTipSeen";

const seen = () => {
  try {
    return localStorage.getItem(SEEN_KEY) === "true";
  } catch {
    return true;
  }
};

/**
 * Shown once when the browser draws WebGL in software (hardware acceleration
 * off or a blocklisted driver): every frame then costs CPU, which players
 * report as the game "using my processor".
 */
export const HardwareAccelerationTip: React.FC<{
  /** The surface's reveal: the tip waits for the farm to be on screen. */
  revealed: Promise<unknown> | undefined;
}> = ({ revealed }) => {
  const { t } = useAppTranslation();
  const [show, setShow] = useState(() => !seen() && gpuInfo().software);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!show || !revealed) return;
    let cancelled = false;
    revealed.then(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [show, revealed]);

  const close = () => {
    setShow(false);
    try {
      localStorage.setItem(SEEN_KEY, "true");
    } catch {
      // Private mode: it shows again next visit, which is harmless.
    }
  };

  return (
    <Modal show={ready && show} onHide={close}>
      <CloseButtonPanel
        onClose={close}
        title={t("hardwareAcceleration.off.title")}
      >
        <p className="text-sm p-2">
          {t("hardwareAcceleration.off.description")}
        </p>
        <Button onClick={close}>{t("gotIt")}</Button>
      </CloseButtonPanel>
    </Modal>
  );
};
