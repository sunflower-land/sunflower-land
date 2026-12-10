import React, { useContext, useState } from "react";
import { useSelector } from "@xstate/react";
import clipboard from "clipboard";

import Switch from "components/ui/Switch";
import { Label } from "components/ui/Label";
import { Button } from "components/ui/Button";
import { Modal } from "components/ui/Modal";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { Context as GameContext } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { flushPendingActions } from "features/game/actions/layoutEffects";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { isPhaserFarm, storeFarmRenderer } from "lib/farmRenderer";
import { renderDiagnostics } from "lib/utils/renderDiagnostics";
import { CONFIG } from "lib/config";

const DISCORD_INVITE = "https://discord.gg/sunflowerland";

const _hasDraft = (state: MachineState) =>
  state.context.draftActions.length > 0;
const _farmId = (state: MachineState) => state.context.farmId;

/**
 * Switches between the new farm (Phaser, the default) and the classic React
 * farm. The choice takes effect on reload, after every queued action is
 * saved: the reload then never hits the unsaved-changes prompt or drops
 * actions. A failed save keeps the player where they are (the machine's
 * error screen shows for a server error).
 *
 * Leaving the new farm first asks why, and points the player at Discord
 * with a copyable diagnostics report.
 */
export const FarmRendererSwitch: React.FC = () => {
  const { gameService } = useContext(GameContext);
  const { t } = useAppTranslation();
  // An unsaved landscaping draft belongs to the landscaping save flow; the
  // switch waits until it is saved or discarded there.
  const hasDraft = useSelector(gameService, _hasDraft);
  const farmId = useSelector(gameService, _farmId);
  const [switching, setSwitching] = useState(false);
  const [failed, setFailed] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle",
  );

  const switchRenderer = async () => {
    if (switching || hasDraft) return;
    setShowFeedback(false);
    setSwitching(true);
    setFailed(false);
    try {
      await flushPendingActions(gameService);
      // Inside the try: blocked or full storage fails like a failed save.
      storeFarmRenderer(!isPhaserFarm);
    } catch {
      setSwitching(false);
      setFailed(true);
      return;
    }
    window.location.reload();
  };

  const onToggle = () => {
    if (switching || hasDraft) return;
    if (isPhaserFarm) {
      setCopyState("idle");
      setShowFeedback(true);
      return;
    }
    void switchRenderer();
  };

  const copyDiagnostics = async () => {
    const report = renderDiagnostics(CONFIG.RELEASE_VERSION, {
      farmId,
      farmRenderer: isPhaserFarm ? "new" : "classic",
    });
    try {
      await navigator.clipboard.writeText(report);
      setCopyState("copied");
    } catch {
      // The async clipboard API is blocked in some webviews and PWAs;
      // fall back to the execCommand copy the Farm ID label uses.
      try {
        clipboard.copy(report);
        setCopyState("copied");
      } catch {
        setCopyState("failed");
      }
    }
  };

  return (
    <div className="mb-1 px-1">
      <Switch
        checked={isPhaserFarm !== switching}
        onChange={onToggle}
        label={t("gameOptions.newVersion")}
        disabled={switching || hasDraft}
      />
      {failed && <Label type="danger">{t("error.wentWrong")}</Label>}

      <Modal show={showFeedback} onHide={() => setShowFeedback(false)}>
        <CloseButtonPanel
          title={t("farmRenderer.feedback.title")}
          onClose={() => setShowFeedback(false)}
        >
          <div className="flex flex-col gap-2 p-1 mb-2 text-sm">
            <p>{t("farmRenderer.feedback.intro")}</p>
            <p>{t("farmRenderer.feedback.discord")}</p>
            <p className="text-xs">{t("farmRenderer.feedback.diagnostics")}</p>
          </div>
          <div className="flex flex-col gap-1">
            <Button onClick={() => void copyDiagnostics()}>
              {copyState === "copied"
                ? t("copied")
                : copyState === "failed"
                  ? t("copy.failed")
                  : t("gameOptions.about.copyDiagnostics")}
            </Button>
            <Button
              onClick={() =>
                window.open(DISCORD_INVITE, "_blank", "noopener,noreferrer")
              }
            >
              {t("gameOptions.about.discord")}
            </Button>
            <div className="flex gap-1">
              <Button
                variant="secondary"
                onClick={() => void switchRenderer()}
                disabled={switching}
              >
                {t("farmRenderer.feedback.switchBack")}
              </Button>
              <Button onClick={() => setShowFeedback(false)}>
                {t("farmRenderer.feedback.keep")}
              </Button>
            </div>
          </div>
        </CloseButtonPanel>
      </Modal>
    </div>
  );
};
