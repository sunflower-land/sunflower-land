import React, { useContext, useEffect, useRef, useState } from "react";
import { useSelector } from "@xstate/react";
import { useNow } from "lib/utils/hooks/useNow";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import {
  REQUIRED_CHEERS,
  type MonumentName,
} from "features/game/types/monuments";
import { SUNNYSIDE } from "assets/sunnyside";
import { Label } from "components/ui/Label";
import {
  SFTDetailPopoverBuffs,
  SFTDetailPopoverInnerPanel,
  SFTDetailPopoverLabel,
  SFTDetailPopoverTradeDetails,
} from "components/ui/SFTDetailPopover";
import {
  BudDetailPopoverBuffs,
  BudDetailPopoverTradeDetails,
} from "features/island/collectibles/components/Bud";
import { getBudImage } from "lib/buds/types";
import helpIcon from "assets/icons/help.webp";
import { ManekiNekoLabel } from "features/island/collectibles/components/ManekiNeko";
import type { InventoryItemName } from "features/game/types/game";
import { secondsToString } from "lib/utils/time";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useWorldAnchor } from "../bridge/useWorldAnchor";
import type { GameBridge, SftPopoverRequest } from "../bridge/GameBridge";

const _villageProjects = (state: MachineState) =>
  state.context.state.socialFarming.villageProjects;

/** Which popover a request is, to tell a second click on the same item. */
const requestKey = (request: SftPopoverRequest) =>
  request ? `${request.anchorId}|${request.name}|${request.budId}` : "";

/**
 * The clicked-SFT detail popover [SFTDetailPopover.tsx / Bud.tsx /
 * PetShrine.tsx active state]: name, buffs, trade details, and (for
 * expiring boosts) the time remaining. Anchored beside the clicked node.
 *
 * Behaves like the DOM's Headless UI Popover [SFTDetailPopover.tsx:157-173]:
 * any press closes it, a second click on the same item closes it rather
 * than reopening it, Escape closes it, and the panel itself is click-through
 * (pointer-events-none) except the monument's, which the DOM leaves solid.
 */
export const SftPopoverUI: React.FC<{ bridge: GameBridge }> = ({ bridge }) => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);
  const [request, setRequest] = useState<SftPopoverRequest>(
    bridge.sftPopover.get(),
  );
  const ref = useRef<HTMLDivElement>(null);
  // The popover the current press dismissed; if the same item reopens it
  // from that press's click, the click was a toggle and it stays closed.
  const dismissedByPress = useRef("");

  useEffect(
    () =>
      bridge.sftPopover.subscribe((next) => {
        if (next && requestKey(next) === dismissedByPress.current) {
          dismissedByPress.current = "";
          // Not mid-notify: the store is still telling other listeners.
          queueMicrotask(() => bridge.sftPopover.set(null));
          return;
        }
        setRequest(next);
      }),
    [bridge],
  );

  useEffect(() => {
    // pointerdown, NOT mousedown: touch pans on the canvas never synthesise
    // mouse events, so on mobile the popover was surviving pans and dragging
    // around with its anchor. Any touch outside — a tap elsewhere or the
    // start of a pan — dismisses it, like native tooltips.
    const press = (event: PointerEvent) => {
      const current = bridge.sftPopover.get();
      dismissedByPress.current = "";
      if (!current) return;
      if (ref.current?.contains(event.target as Node)) return;
      dismissedByPress.current = requestKey(current);
      bridge.sftPopover.set(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") bridge.sftPopover.set(null);
    };
    document.addEventListener("pointerdown", press, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", press, true);
      document.removeEventListener("keydown", escape);
    };
  }, [bridge]);

  // [Monument.tsx:268-272] the cheer count is live, not the click's snapshot.
  const villageProjects = useSelector(gameService, _villageProjects);
  const cheersProgress =
    request?.cheersProgress !== undefined && request.name
      ? `${villageProjects[request.name as MonumentName]?.cheers ?? 0}/${
          REQUIRED_CHEERS[request.name as MonumentName]
        }`
      : undefined;

  const rect = useWorldAnchor(request?.anchorId ?? "sft-popover");
  const now = useNow({ live: !!request?.expiresAt || !!request?.readyAt });
  if (!request || !rect || !rect.visible) return null;

  const secondsToExpire = request.expiresAt
    ? (request.expiresAt - now) / 1000
    : undefined;

  return (
    <div
      ref={ref}
      className={
        cheersProgress !== undefined
          ? "absolute pointer-events-auto"
          : "absolute pointer-events-none"
      }
      style={{
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        transform: "translateX(-100%)",
        zIndex: 40,
      }}
    >
      <SFTDetailPopoverInnerPanel>
        {request.budId !== undefined ? (
          <>
            <div className="flex space-x-1 relative">
              <img
                src={getBudImage(request.budId)}
                className="absolute"
                style={{ width: `48px`, bottom: "-4px", left: "-15px" }}
              />
              <span
                className="text-xs whitespace-nowrap underline"
                style={{ paddingLeft: "20px" }}
              >{`Bud ${request.budId}`}</span>
            </div>
            <BudDetailPopoverBuffs id={request.budId} />
            <BudDetailPopoverTradeDetails id={request.budId} />
          </>
        ) : request.name ? (
          <>
            <SFTDetailPopoverLabel name={request.name as InventoryItemName} />
            {secondsToExpire !== undefined && secondsToExpire > 0 && (
              <Label
                type="info"
                icon={SUNNYSIDE.icons.stopwatch}
                className="mt-2 mb-2"
              >
                <span className="text-xs">
                  {t("time.remaining", {
                    time: secondsToString(secondsToExpire, {
                      length: "medium",
                      isShortFormat: true,
                      removeTrailingZeros: true,
                    }),
                  })}
                </span>
              </Label>
            )}
            {request.readyAt !== undefined ? (
              // [Bean.tsx] a growing bean: name and time left only.
              <Label type="info" className="mt-2 mb-2 -ml-1">
                <span className="text-xs">
                  {`${t("ready.in")}: ${secondsToString(
                    Math.max((request.readyAt - now) / 1000, 0),
                    { length: "medium" },
                  )}`}
                </span>
              </Label>
            ) : cheersProgress !== undefined ? (
              // [Monument.tsx] name and cheer progress only.
              <Label type="info" icon={helpIcon} className="ml-2 sm:ml-0">
                {t("cheers.progress", { progress: cheersProgress })}
              </Label>
            ) : (
              <>
                {request.variant === "manekiNeko" && <ManekiNekoLabel />}
                <SFTDetailPopoverBuffs
                  name={request.name as InventoryItemName}
                />
                <SFTDetailPopoverTradeDetails
                  name={request.name as InventoryItemName}
                />
              </>
            )}
          </>
        ) : null}
      </SFTDetailPopoverInnerPanel>
    </div>
  );
};
