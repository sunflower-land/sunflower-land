import type Phaser from "phaser";

/**
 * What a placed entity looks like right now, so landscaping can drag THAT
 * instead of an approximation [MovableComponent drags the live child].
 *
 * Each renderer that draws movable placements registers a lookup from the
 * landscaping name + id to the display objects it drew for it. The
 * controller snapshots the visible ones when a drag starts (the textures are
 * on screen, so nothing has to load) and moves the copy while the renderer
 * hides the original [landscapingMoving].
 */
export type MovableLookup = (
  name: string,
  id: string,
) => readonly (Phaser.GameObjects.GameObject | undefined)[] | undefined;

const LOOKUPS = new WeakMap<Phaser.Scene, Set<MovableLookup>>();

export const registerMovableArt = (
  scene: Phaser.Scene,
  lookup: MovableLookup,
): (() => void) => {
  let set = LOOKUPS.get(scene);
  if (!set) {
    set = new Set();
    LOOKUPS.set(scene, set);
  }
  set.add(lookup);
  return () => {
    LOOKUPS.get(scene)?.delete(lookup);
  };
};

/** Every object any renderer drew for this placement (a house + its row). */
export const movableArtObjects = (
  scene: Phaser.Scene,
  name: string,
  id: string,
): Phaser.GameObjects.GameObject[] => {
  const out: Phaser.GameObjects.GameObject[] = [];
  LOOKUPS.get(scene)?.forEach((lookup) => {
    lookup(name, id)?.forEach((object) => {
      if (object) out.push(object);
    });
  });
  return out;
};

type Drawable = Phaser.GameObjects.GameObject &
  Phaser.GameObjects.Components.Transform &
  Phaser.GameObjects.Components.Visible &
  Phaser.GameObjects.Components.Depth &
  Phaser.GameObjects.Components.Origin &
  Phaser.GameObjects.Components.Flip &
  Phaser.GameObjects.Components.AlphaSingle & {
    texture: Phaser.Textures.Texture;
    frame: Phaser.Textures.Frame;
  };

const isDrawable = (
  object: Phaser.GameObjects.GameObject,
): object is Drawable => {
  const candidate = object as Partial<Drawable>;
  return (
    !!candidate.texture &&
    !!candidate.frame &&
    typeof candidate.x === "number" &&
    typeof candidate.setFlipX === "function" &&
    candidate.texture.key !== "__DEFAULT" &&
    candidate.texture.key !== "__MISSING"
  );
};

/**
 * A static copy of an entity's visible images, laid out relative to its
 * placement box so it can be re-placed at any other box.
 */
export class DragSnapshot {
  private parts: {
    image: Phaser.GameObjects.Image;
    dx: number;
    dy: number;
  }[] = [];

  constructor(
    scene: Phaser.Scene,
    objects: Phaser.GameObjects.GameObject[],
    box: { x: number; y: number },
    depth: number,
  ) {
    objects
      .filter(isDrawable)
      .filter((object) => object.visible && object.alpha > 0)
      .sort((a, b) => a.depth - b.depth)
      .forEach((object, index) => {
        const image = scene.add
          .image(object.x, object.y, object.texture.key, object.frame.name)
          .setOrigin(object.originX, object.originY)
          .setScale(object.scaleX, object.scaleY)
          .setFlip(object.flipX, object.flipY)
          .setAlpha(object.alpha)
          .setDepth(depth + index * 0.001);
        this.parts.push({ image, dx: object.x - box.x, dy: object.y - box.y });
      });
  }

  get empty() {
    return this.parts.length === 0;
  }

  /** Put the copy at a new box origin (world px). */
  moveTo(x: number, y: number) {
    this.parts.forEach(({ image, dx, dy }) =>
      image.setPosition(x + dx, y + dy),
    );
  }

  setVisible(visible: boolean) {
    this.parts.forEach(({ image }) => image.setVisible(visible));
  }

  destroy() {
    this.parts.forEach(({ image }) => image.destroy());
    this.parts = [];
  }
}
