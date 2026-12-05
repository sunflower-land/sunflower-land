import React, {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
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
import { WeatherItemStatusLabel } from "features/island/collectibles/components/WeatherItem";
import { isWeatherItemName } from "features/game/types/weatherItems";
import type { InventoryItemName } from "features/game/types/game";
import { secondsToString } from "lib/utils/time";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useWorldAnchor } from "../bridge/useWorldAnchor";
import type { GameBridge, SftPopoverRequest } from "../bridge/GameBridge";

const _villageProjects = (state: MachineState) =>
  state.context.state.socialFarming.villageProjects;

/**
 * The clicked-SFT detail popover [SFTDetailPopover.tsx / Bud.tsx /
 * PetShrine.tsx active state]: name, buffs, trade details, and (for
 * expiring boosts) the time remaining. Anchored beside the clicked node.
 *
 * Behaves like the DOM's Headless UI Popover [SFTDetailPopover.tsx:157-173]:
 * an outside click closes it (so a second click on the same item closes it
 * rather than reopening it), Escape closes it, and the panel itself is
 * click-through (pointer-events-none) except the monument's, which the DOM
 * leaves solid.
 */
export const SftPopoverUI: React.FC<{ bridge: GameBridge }> = ({ bridge }) => {
  const { t } = useAppTranslation();
  const { gameService } = useContext(Context);
  const [request, setRequest] = useState<SftPopoverRequest>(
    bridge.sftPopover.get(),
  );
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => bridge.sftPopover.subscribe(setRequest), [bridge]);

  useEffect(() => {
    if (!request) return;
    // [Headless UI useOutsideClick] a press that starts outside and ends in
    // a click (or a touchend) outside closes it. A wheel, pinch or trackpad
    // scroll never does, and a pan closes it when the finger or button
    // lifts — meanwhile the popover rides along with its anchor, as the DOM
    // popover follows its button.
    let startedOutside = false;
    const outside = (event: Event) =>
      !!ref.current && !ref.current.contains(event.target as Node);
    const onDown = (event: PointerEvent) => {
      startedOutside = outside(event);
    };
    const onEnd = (event: Event) => {
      if (startedOutside && outside(event)) bridge.sftPopover.set(null);
      startedOutside = false;
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") bridge.sftPopover.set(null);
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("click", onEnd, true);
    document.addEventListener("touchend", onEnd, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("click", onEnd, true);
      document.removeEventListener("touchend", onEnd, true);
      document.removeEventListener("keydown", escape);
    };
  }, [request, bridge]);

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

  // [SFTDetailPopover.tsx / Bud.tsx] Headless UI's PopoverPanel anchor
  // "left start" runs floating-ui's shift + flip + size against the viewport:
  // it sits to the left of the node, top-aligned, flips to the right when
  // there is no room on the left, slides up/down to stay on screen and caps
  // its height at the viewport. Runs after every render (content and anchor
  // both move), writing the position straight onto the element.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !rect) return;
    const parent = (
      el.offsetParent as HTMLElement | null
    )?.getBoundingClientRect() ?? { left: 0, top: 0 };
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    el.style.maxHeight = `${viewportHeight}px`;
    // Measure at the parent origin so shrink-to-fit width is never squeezed
    // by the previous position.
    el.style.left = "0px";
    const width = el.offsetWidth;
    const height = Math.min(el.scrollHeight, viewportHeight);

    const anchorLeft = parent.left + rect.left;
    const anchorRight = anchorLeft + rect.width;
    const overflowLeft = width - anchorLeft;
    const overflowRight = anchorRight + width - viewportWidth;
    const flipRight =
      overflowLeft > 0 && (overflowRight <= 0 || overflowRight < overflowLeft);
    const left = flipRight ? anchorRight : anchorLeft - width;

    let top =
      parent.top + rect.top - (request?.align === "center" ? height / 2 : 0);
    top = Math.max(0, Math.min(top, viewportHeight - height));

    el.style.left = `${left - parent.left}px`;
    el.style.top = `${top - parent.top}px`;
  });

  if (!request || !rect || !rect.visible) return null;

  const secondsToExpire = request.expiresAt
    ? (request.expiresAt - now) / 1000
    : undefined;

  return (
    <div
      ref={ref}
      className={`absolute overflow-auto ${
        cheersProgress !== undefined && !request.hover
          ? "pointer-events-auto"
          : "pointer-events-none"
      }`}
      style={{ zIndex: 40 }}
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
            {request.weather && isWeatherItemName(request.name) && (
              <WeatherItemStatusLabel
                name={request.name}
                status={request.weather.status}
                canRenew={request.weather.canRenew}
                className="mx-2"
              />
            )}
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
