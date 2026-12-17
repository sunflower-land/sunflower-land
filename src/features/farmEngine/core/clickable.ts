import Phaser from "phaser";
import { openModals } from "components/ui/openModals";
import { PAN_DEAD_ZONE_CSS_PX } from "./camera";
import { DPR } from "./rendering";
import { applyHoverGlow, clearHoverGlow, type GlowTarget } from "./hoverGlow";
import { press } from "./juice";
import { playActionSound } from "lib/utils/actionSounds";

/**
 * The engine's clickable affordance: hand cursor + click + hover callback +
 * the shader hover glow (core/hoverGlow.ts). Interactive objects are usually
 * invisible Zones, so a renderer passes `glow` to say which art lights up.
 * (History: a scale-up and a flat 1px tinted-copy outline were both tried
 * and rejected — the outline traced baked-in shadows.)
 *
 * Hover follows the DOM's mouseenter/mouseleave [FertilePlot.tsx
 * handleMouseEnter]:
 *  - the popover is decided when the pointer enters, so a click that acts
 *    (plant, chop...) hides it until the pointer leaves and comes back, while
 *    a click that changes nothing (a growing crop, no tool) leaves it up;
 *  - a mobile tap is an emulated mouseenter + click: it raises the hover on
 *    the tapped entity, which stays until the next tap lands elsewhere;
 *  - leaving the canvas (onto the HUD, a modal) is a mouseleave, and after
 *    the camera moves under a still cursor the hover is re-tested;
 *  - entities that are dead to clicks (visiting, landscaping) show no
 *    cursor, glow or popover [MapPlacement pointer-events-none].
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
   * mushrooms and airdrops, Home.tsx painting].
   */
  landscapingClickable?: boolean;
  /**
   * A click that acted may be followed by a hover on the next mouse move.
   * Resource nodes swap to a different component when depleted [Tree.tsx ->
   * DepletedTree.tsx], whose mouseenter fires on that move and shows the
   * respawn timer.
   */
  rehoverAfterAct?: boolean;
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

type ClickableScene = Phaser.Scene & {
  landscapingActive?: boolean;
  visitingActive?: boolean;
  farmCamera?: { isPanning?: boolean };
  bridge?: {
    ui: { get(): { showAnimations: boolean } };
    select<S>(selector: (state: { context: { state: unknown } }) => S): S;
    modalOpen: { subscribe(listener: (open: boolean) => void): () => void };
  };
};

/** The one live hover per scene (one mouse, or the last tapped entity). */
type SceneHover = {
  /** Ends the current hover, if any. */
  clear?: () => void;
  /** The press whose tap raised the current touch hover. */
  touchPress?: number;
  /** Whether the holder has gone click-dead (mode switched under it). */
  inert?: () => boolean;
};
const sceneHovers = new WeakMap<Phaser.Scene, SceneHover>();

function hoverOf(scene: ClickableScene): SceneHover {
  const existing = sceneHovers.get(scene);
  if (existing) return existing;
  const hover: SceneHover = {};
  sceneHovers.set(scene, hover);
  const end = () => hover.clear?.();

  // [mouseleave] the pointer left the canvas — onto the HUD, a popover, a
  // modal. Phaser only reports that game-wide, never per object.
  scene.input.on(Phaser.Input.Events.GAME_OUT, end);
  // A modal opening covers the world [FarmModals / any Modal primitive].
  const stopFarmModal = scene.bridge?.modalOpen.subscribe((open) => {
    if (open) end();
  });
  const stopHudModal = openModals.subscribe((count) => {
    if (count > 0) end();
  });
  // A tap anywhere that isn't the entity holding the touch hover moves the
  // emulated mouse off it [mobile mouseleave]. Runs after the objects' own
  // pointerup, so a tap that raised a hover has already stamped it.
  const onSceneUp = (pointer: Phaser.Input.Pointer) => {
    if (!pointer.wasTouch || hover.touchPress === undefined) return;
    if (hover.touchPress === pointer.downTime) return;
    if (pointer.getDistance() > PAN_DEAD_ZONE_CSS_PX * DPR) return;
    if (scene.farmCamera?.isPanning) return;
    end();
  };
  scene.input.on(Phaser.Input.Events.POINTER_UP, onSceneUp);
  // A press on the page outside the canvas (HUD, overlay buttons).
  const onDocumentDown = (event: PointerEvent) => {
    if (event.target !== scene.game.canvas) end();
  };
  document.addEventListener("pointerdown", onDocumentDown, true);
  // Entering landscaping or a visit under a hovered entity ends its hover.
  const onUpdate = () => {
    if (hover.inert?.()) end();
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, onUpdate);

  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    end();
    scene.input?.off(Phaser.Input.Events.GAME_OUT, end);
    scene.input?.off(Phaser.Input.Events.POINTER_UP, onSceneUp);
    stopFarmModal?.();
    stopHudModal();
    scene.events.off(Phaser.Scenes.Events.UPDATE, onUpdate);
    document.removeEventListener("pointerdown", onDocumentDown, true);
    sceneHovers.delete(scene);
  });
  return hover;
}

/**
 * Clicks are dead here: landscaping (unless the entity stays live in edit
 * mode), or a visit for a non-visit entity.
 */
const isInert = (
  scene: ClickableScene,
  visitClickable?: boolean,
  landscapingClickable?: boolean,
) =>
  (!!scene.landscapingActive && !landscapingClickable) ||
  (!!scene.visitingActive && !visitClickable);

const _farmState = (state: { context: { state: unknown } }) =>
  state.context.state;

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
    rehoverAfterAct,
  }: ClickableOptions = {},
) {
  const flags = scene as ClickableScene;
  const inert = () => isInert(flags, visitClickable, landscapingClickable);
  // Containers must have set their own hit area before this.
  if (!obj.input) {
    obj.setInteractive({ useHandCursor: true });
  }
  // [MapPlacement pointer-events-none] no hand over a dead entity, and the
  // state's own cursor otherwise (not-allowed, or none on a no-op). Phaser
  // reads `cursor` as the pointer enters, so a getter tracks both.
  const input = obj.input as Phaser.Types.Input.InteractiveObject;
  const handCursor = input.cursor;
  const offer = () => affordance?.() ?? "pointer";
  Object.defineProperty(input, "cursor", {
    configurable: true,
    get: () => {
      if (inert()) return false;
      const current = offer();
      return current === "pointer" ? handCursor : current;
    },
    set: () => undefined,
  });

  // [MapPlacement pointer-events-none] on a visit, an entity that isn't
  // visit-clickable lets clicks (and hover) fall through to whatever is
  // underneath — a help disc, the home building — instead of swallowing them.
  if (!visitClickable) {
    const syncVisiting = (visiting: boolean) => {
      if (obj.input) obj.input.enabled = !visiting;
    };
    syncVisiting(!!flags.visitingActive);
    scene.events.on(VISITING_CHANGED, syncVisiting);
    obj.once("destroy", () => scene.events.off(VISITING_CHANGED, syncVisiting));
  }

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

  /** A click acted on us: no hover until the pointer leaves and re-enters. */
  let hoverSuppressed = false;
  /** This entity holds the scene's hover right now. */
  let hovering = false;

  const endHover = () => {
    if (!hovering) return;
    hovering = false;
    const hover = sceneHovers.get(scene);
    if (hover?.clear === endHover) {
      hover.clear = undefined;
      hover.touchPress = undefined;
      hover.inert = undefined;
    }
    hideGlow();
    onHoverChange?.(false);
  };
  const startHover = (touchPress?: number) => {
    if (inert()) return;
    const hover = hoverOf(flags);
    if (hover.clear !== endHover) hover.clear?.();
    hover.clear = endHover;
    hover.touchPress = touchPress;
    hover.inert = inert;
    if (hovering) return;
    hovering = true;
    // Landscaping has its own selection treatment; isInert covers it. Only
    // an actionable state lights up [hover:img-highlight].
    if (offer() === "pointer") showGlow();
    onHoverChange?.(true);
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
    if (inert()) return;
    if (flags.bridge && !flags.bridge.ui.get().showAnimations) return;
    const art = ownPressArt ? undefined : glow?.();
    if (art) releasePress = press(art);
  });

  obj.on("pointerup", (pointer: Phaser.Input.Pointer) => {
    // Normal world interactions are inert in landscaping mode [Land.tsx
    // swaps to READONLY components]; selection is the controller's job.
    const samePress =
      pressStamp !== undefined && pressStamp === pointer.downTime;
    pressStamp = undefined;
    endPress();
    if (inert()) return;
    // [onClick] only the primary button (and touch) clicks.
    if (pointer.button !== 0) return;
    // The press has to have started on us, and stayed put: neither ending
    // away from where it began, nor having panned the farm on the way.
    if (!samePress) return;
    if (pointer.getDistance() > PAN_DEAD_ZONE_CSS_PX * DPR) return;
    if (flags.farmCamera?.isPanning) return;

    // [mobile] the emulated mouseenter comes before the click.
    if (pointer.wasTouch && onHoverChange) startHover(pointer.downTime);
    const before = flags.bridge?.select(_farmState);
    // A reducer that rejects the tap throws out of bridge.dispatch. In the
    // DOM that stays inside one onClick; here it would abort the rest of
    // Phaser's pointer-up processing (the scene-level POINTER_UP the camera
    // relies on), so it is logged instead.
    try {
      onClick();
    } catch (error) {
      playActionSound("refuse");
      // eslint-disable-next-line no-console
      console.error("[farmEngine] click handler failed", error);
    }
    // A click that acted is followed by no fresh mouseenter, so the hover
    // the player entered with doesn't turn into a popover for what they
    // just did (planting a seed must not pop its timer).
    const acted =
      before !== undefined && flags.bridge?.select(_farmState) !== before;
    if (acted && hovering) {
      endHover();
      hoverSuppressed = !pointer.wasTouch && !rehoverAfterAct;
    }
  });

  obj.on("pointerover", (pointer: Phaser.Input.Pointer) => {
    // A held pointer entering is a tap or a pan crossing over, not a hover.
    if (pointer.wasTouch || pointer.isDown) return;
    if (hoverSuppressed) return;
    startHover();
  });
  // The hover can end while the pointer stays put (it left the canvas for a
  // popover and came back, a modal opened and closed): moving over the
  // entity again is a fresh mouseenter.
  obj.on("pointermove", (pointer: Phaser.Input.Pointer) => {
    if (pointer.wasTouch || pointer.isDown || hovering || hoverSuppressed) {
      return;
    }
    startHover();
  });
  obj.on("pointerout", (pointer: Phaser.Input.Pointer) => {
    endPress();
    // A finger lifting is not a mouseleave: a tapped entity keeps its hover
    // until the next tap lands elsewhere.
    if (pointer.wasTouch) {
      if (!hovering) hideGlow();
      return;
    }
    hoverSuppressed = false;
    endHover();
    // Phaser resets the hand on the way out only if `cursor` was set then.
    if (inert()) {
      (
        scene.input.manager as Phaser.Input.InputManager & {
          resetCursor(object: null, force: boolean): void;
        }
      ).resetCursor(null, true);
    }
  });
  obj.once("destroy", () => {
    endPress();
    endHover();
    hideGlow();
  });
}
