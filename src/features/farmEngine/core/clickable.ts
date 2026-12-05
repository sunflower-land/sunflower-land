import type Phaser from "phaser";
import { PAN_DEAD_ZONE_CSS_PX } from "./camera";
import { DPR } from "./rendering";
import { applyHoverGlow, clearHoverGlow, type GlowTarget } from "./hoverGlow";
import { press } from "./juice";

/**
 * The engine's clickable affordance: hand cursor + click + hover callback +
 * the shader hover glow (core/hoverGlow.ts). Interactive objects are usually
 * invisible Zones, so a renderer passes `glow` to say which art lights up.
 * (History: a scale-up and a flat 1px tinted-copy outline were both tried
 * and rejected — the outline traced baked-in shadows.)
 *
 * Hover popovers are a browse affordance, not click feedback: after a click
 * the hover is cleared and stays suppressed until the pointer leaves and
 * re-enters, so acting on a node (plant, chop...) doesn't instantly pop the
 * timer tooltip over it. Touch taps never raise hover at all — Phaser fires
 * pointerover as part of the tap (pointer already down).
 */

type ClickableObject =
  | Phaser.GameObjects.Image
  | Phaser.GameObjects.Sprite
  | Phaser.GameObjects.Container
  | Phaser.GameObjects.Zone;

type ClickableOptions = {
  onHoverChange?: (hovered: boolean) => void;
  /**
   * Art lit by the hover glow. A getter, because renderers swap the art
   * object as state changes (growth stages, animated art).
   */
  glow?: () => GlowTarget | undefined;
  /**
   * Stay clickable while visiting another farm [MapPlacement
   * enableOnVisitClick] — everything else is click-dead on a visit.
   */
  visitClickable?: boolean;
  /**
   * Skip the generic one-pixel press sink, for art that draws its own
   * pressed state (a round button swapping to its pressed frame).
   */
  ownPressArt?: boolean;
  /**
   * Stays clickable in landscaping: things the DOM keeps rendering (and
   * clickable) in edit mode that are not placements themselves [Land.tsx
   * mushrooms and airdrops, Home.tsx painting, Boulder.tsx].
   */
  landscapingClickable?: boolean;
  /**
   * What hovering offers right now [the DOM's cursor-pointer +
   * hover:img-highlight, cursor-not-allowed while a "no tool" warning shows,
   * or neither on a no-op state such as a growing crop]. Only "pointer"
   * lights the glow. Default: always "pointer".
   */
  affordance?: () => Affordance;
};

/**
 * Emitted on the scene (with the new flag) when visiting starts or ends.
 * FarmScene owns `visitingActive` and fires this.
 */
export const VISITING_CHANGED = "farm:visiting-changed";

export type Affordance = "pointer" | "not-allowed" | "default";

export function makeClickable(
  scene: Phaser.Scene,
  obj: ClickableObject,
  onClick: () => void,
  {
    onHoverChange,
    visitClickable,
    glow,
    ownPressArt,
    affordance,
    landscapingClickable,
  }: ClickableOptions = {},
) {
  // Containers must have set their own hit area before this.
  if (!obj.input) {
    obj.setInteractive({ useHandCursor: true });
  }

  // [MapPlacement pointer-events-none] on a visit, an entity that isn't
  // visit-clickable lets clicks (and hover) fall through to whatever is
  // underneath — a help disc, the home building — instead of swallowing them.
  if (!visitClickable) {
    const syncVisiting = (visiting: boolean) => {
      if (obj.input) obj.input.enabled = !visiting;
    };
    syncVisiting(!!(scene as { visitingActive?: boolean }).visitingActive);
    scene.events.on(VISITING_CHANGED, syncVisiting);
    obj.once("destroy", () => scene.events.off(VISITING_CHANGED, syncVisiting));
  }

  let hoverSuppressed = false;
  // Whether this object raised the hover, so its destruction can lower it
  // [a DOM popover's state dies with its component].
  let hovered = false;
  let glowing: GlowTarget | undefined;
  const showGlow = () => {
    const art = glow?.();
    if (!art || glowing === art) return;
    if (glowing) clearHoverGlow(glowing);
    applyHoverGlow(scene, art);
    glowing = art;
  };
  const hideGlow = () => {
    if (glowing) clearHoverGlow(glowing);
    glowing = undefined;
  };

  // Click on RELEASE, not press: a pan that happens to start on an entity
  // must stay a pan (mobile users drag from wherever their finger lands).
  // The travel guard shares the camera's pan dead zone, so any release that
  // the camera would treat as a drag is never a click.
  //
  // `pointer.downX/downY` (what getDistance measures from) belong to whatever
  // press Phaser last saw — not necessarily the one being released here, since
  // a pointerup can be delivered to an object that never received the matching
  // pointerdown (a press that began on a modal above the canvas, or one
  // swallowed by the input gate while a modal was open). Measuring against a
  // stale press reads as a huge travel distance and silently eats the click.
  // Stamping the press identity (downTime changes on every real press) ties
  // the guard to THIS press and makes staleness impossible.
  let pressStamp: number | undefined;
  // Press feedback: the art sinks a pixel while held [core/juice.ts].
  let releasePress: (() => void) | undefined;
  const endPress = () => {
    releasePress?.();
    releasePress = undefined;
  };
  obj.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
    pressStamp = pointer.downTime;
    endPress();
    const flags = scene as {
      landscapingActive?: boolean;
      visitingActive?: boolean;
      bridge?: { ui: { get(): { showAnimations: boolean } } };
    };
    if (flags.landscapingActive && !landscapingClickable) return;
    if (flags.visitingActive && !visitClickable) return;
    if (flags.bridge && !flags.bridge.ui.get().showAnimations) return;
    const art = ownPressArt ? undefined : glow?.();
    if (art) releasePress = press(art);
  });

  obj.on("pointerup", (pointer: Phaser.Input.Pointer) => {
    // Normal world interactions are inert in landscaping mode [Land.tsx
    // swaps to READONLY components]; selection is the controller's job.
    const flags = scene as {
      landscapingActive?: boolean;
      visitingActive?: boolean;
    };
    const samePress =
      pressStamp !== undefined && pressStamp === pointer.downTime;
    pressStamp = undefined;
    endPress();
    if (flags.landscapingActive && !landscapingClickable) return;
    if (flags.visitingActive && !visitClickable) return;
    // [onClick] only the primary button (and touch) clicks.
    if (pointer.button !== 0) return;
    // The press has to have started on us, and stayed put: neither ending
    // away from where it began, nor having panned the farm on the way.
    if (!samePress) return;
    if (pointer.getDistance() > PAN_DEAD_ZONE_CSS_PX * DPR) return;
    if (
      (scene as { farmCamera?: { isPanning?: boolean } }).farmCamera?.isPanning
    ) {
      return;
    }
    hideGlow();
    if (onHoverChange) {
      hoverSuppressed = true;
      hovered = false;
      onHoverChange(false);
    }
    // A reducer that rejects the tap throws out of bridge.dispatch. In the
    // DOM that stays inside one onClick; here it would abort the rest of
    // Phaser's pointer-up processing (the scene-level POINTER_UP the camera
    // relies on), so it is logged instead.
    try {
      onClick();
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error("[farmEngine] click handler failed", error);
    }
  });

  obj.on("pointerover", (pointer: Phaser.Input.Pointer) => {
    // Phaser has just written the hand cursor; swap it for this state's.
    const offer = affordance?.() ?? "pointer";
    if (offer !== "pointer" && obj.input) {
      obj.input.cursor = offer;
      (
        scene.input.manager as unknown as {
          setCursor(input: { cursor: string }): void;
        }
      ).setCursor({ cursor: offer });
    } else if (obj.input) {
      obj.input.cursor = "pointer";
    }
    // A held pointer entering is a tap or a pan crossing over, not a hover.
    if (hoverSuppressed || pointer.isDown) return;
    const flags = scene as { landscapingActive?: boolean };
    // Landscaping has its own selection treatment; don't double up. Only an
    // actionable state lights up [hover:img-highlight].
    if (
      (!flags.landscapingActive || landscapingClickable) &&
      offer === "pointer"
    ) {
      showGlow();
    }
    hovered = true;
    onHoverChange?.(true);
  });
  obj.on("pointerout", () => {
    hoverSuppressed = false;
    hovered = false;
    endPress();
    hideGlow();
    onHoverChange?.(false);
  });
  obj.once("destroy", () => {
    endPress();
    hideGlow();
    if (hovered) {
      hovered = false;
      onHoverChange?.(false);
    }
  });
}
