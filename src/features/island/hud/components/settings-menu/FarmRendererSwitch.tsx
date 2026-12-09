import React, { useContext, useState } from "react";
import { useSelector } from "@xstate/react";

import Switch from "components/ui/Switch";
import { Label } from "components/ui/Label";
import { Context as GameContext } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { flushPendingActions } from "features/game/actions/layoutEffects";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { isPhaserFarm, storeFarmRenderer } from "lib/farmRenderer";

const _hasDraft = (state: MachineState) =>
  state.context.draftActions.length > 0;

/**
 * Switches between the new farm (Phaser, the default) and the classic React
 * farm. The choice takes effect on reload, after every queued action is
 * saved: the reload then never hits the unsaved-changes prompt or drops
 * actions. A failed save keeps the player where they are (the machine's
 * error screen shows for a server error).
 */
export const FarmRendererSwitch: React.FC = () => {
  const { gameService } = useContext(GameContext);
  const { t } = useAppTranslation();
  // An unsaved landscaping draft belongs to the landscaping save flow; the
  // switch waits until it is saved or discarded there.
  const hasDraft = useSelector(gameService, _hasDraft);
  const [switching, setSwitching] = useState(false);
  const [failed, setFailed] = useState(false);

  const switchRenderer = async () => {
    if (switching || hasDraft) return;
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

  return (
    <div className="mb-1 px-1">
      <Switch
        checked={isPhaserFarm !== switching}
        onChange={() => void switchRenderer()}
        label={t("gameOptions.newVersion")}
        disabled={switching || hasDraft}
      />
      {failed && <Label type="danger">{t("error.wentWrong")}</Label>}
    </div>
  );
};
