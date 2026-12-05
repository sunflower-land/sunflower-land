import Phaser from "phaser";

/**
 * Hover affordance, attempt three (scale-up and a flat 1px outline were both
 * rejected): a shader glow that knows the difference between art and shadow.
 *
 * Farm sprites bake their drop shadows in as SEMI-TRANSPARENT pixels, so any
 * effect keyed off "alpha > 0" (Phaser's built-in Glow FX included) traces a
 * halo around the shadow blob. This pipeline thresholds alpha first — only
 * near-opaque pixels count as the body — then draws:
 *
 *  - a hairline white rim hugging the solid silhouette (HALF a source px —
 *    Adam's call: half the weight of the art's own 1px lines, rim only, no
 *    halo),
 *  - a slight brightness lift on the body itself.
 */

const FRAG = `
precision mediump float;

uniform sampler2D uMainSampler;
uniform vec2 uTexel;
uniform float uZoom;

varying vec2 outTexCoord;

// Alpha above this is "body"; baked shadows sit well below it.
const float SOLID = 0.8;

void main() {
  vec4 base = texture2D(uMainSampler, outTexCoord);
  float isSolid = step(SOLID, base.a);

  // A non-solid pixel is rim when a solid pixel sits within HALF a source
  // pixel: uTexel is one framebuffer texel, uZoom is framebuffer pixels per
  // source pixel.
  vec2 halfPx = uTexel * uZoom * 0.5;
  float near = 0.0;
  for (int dx = -1; dx <= 1; dx++) {
    for (int dy = -1; dy <= 1; dy++) {
      vec2 offset = vec2(float(dx), float(dy)) * halfPx;
      near = max(near, step(SOLID, texture2D(uMainSampler, outTexCoord + offset).a));
    }
  }
  float rim = (1.0 - isSolid) * near;

  // Body: gentle lift so the whole sprite reads "active".
  vec3 lifted = clamp(base.rgb * 1.18, 0.0, 1.0);

  vec3 color = mix(base.rgb, lifted, isSolid);
  float alpha = base.a;
  color = mix(color, vec3(1.0), rim);
  alpha = max(alpha, rim);

  gl_FragColor = vec4(color * alpha, alpha);
}
`;

export class HoverGlowPipeline extends Phaser.Renderer.WebGL.Pipelines
  .PostFXPipeline {
  constructor(game: Phaser.Game) {
    super({ game, fragShader: FRAG });
  }

  onPreRender() {
    // Framebuffer pixels per source pixel, read every frame so the rim stays
    // one hairline wide through a zoom (backing store is physical pixels;
    // camera zoom already includes DPR).
    const camera = (this.gameObject as Phaser.GameObjects.GameObject | null)
      ?.scene?.cameras?.main;
    this.set1f("uZoom", camera ? camera.zoom : 1);
    this.set2f("uTexel", 1 / this.renderer.width, 1 / this.renderer.height);
  }

  /**
   * The post pass draws a full-canvas quad. Scissor it to the glowing
   * object's screen box, so it shades a few thousand pixels instead of the
   * whole (DPR-scaled) canvas on every hover frame.
   */
  onDraw(renderTarget: Phaser.Renderer.WebGL.RenderTarget) {
    const target = this.gameObject as Phaser.GameObjects.GameObject | null;
    const scissored = target ? this.scissorTo(target) : false;
    this.bindAndDraw(renderTarget);
    if (scissored) this.renderer.resetScissor();
  }

  /** Limit the GL scissor to `target`'s screen box (within the current one). */
  private scissorTo(target: Phaser.GameObjects.GameObject): boolean {
    const object = target as GlowTarget;
    const camera = object.scene?.cameras?.main;
    // Draws into a camera framebuffer would need that buffer's coordinates.
    if (!camera || camera.hasPostPipeline || !object.getBounds) return false;
    const bounds = object.getBounds();
    // The camera's view transform (zoom and origin, without scroll), as
    // Phaser's own GetCalcMatrix uses it; not in Phaser's typings.
    const { matrix } = camera as unknown as {
      matrix: Phaser.GameObjects.Components.TransformMatrix;
    };
    const scrollX = camera.scrollX * object.scrollFactorX;
    const scrollY = camera.scrollY * object.scrollFactorY;
    matrix.transformPoint(
      bounds.left - scrollX,
      bounds.top - scrollY,
      corners[0],
    );
    matrix.transformPoint(
      bounds.right - scrollX,
      bounds.bottom - scrollY,
      corners[1],
    );
    let x = Math.floor(Math.min(corners[0].x, corners[1].x)) - SCISSOR_PAD;
    let y = Math.floor(Math.min(corners[0].y, corners[1].y)) - SCISSOR_PAD;
    let right = Math.ceil(Math.max(corners[0].x, corners[1].x)) + SCISSOR_PAD;
    let bottom = Math.ceil(Math.max(corners[0].y, corners[1].y)) + SCISSOR_PAD;

    const renderer = this.renderer;
    const current = renderer.currentScissor as ArrayLike<number> | null;
    if (current) {
      x = Math.max(x, current[0]);
      y = Math.max(y, current[1]);
      right = Math.min(right, current[0] + current[2]);
      bottom = Math.min(bottom, current[1] + current[3]);
    }
    const width = Math.max(0, right - x);
    const height = Math.max(0, bottom - y);
    // Phaser keeps SCISSOR_TEST enabled; GL's scissor origin is bottom-left.
    this.gl.scissor(
      x,
      renderer.drawingBufferHeight - y - height,
      width,
      height,
    );
    return true;
  }
}

/** Screen px kept around the box: the rim and FX padding sit just outside. */
const SCISSOR_PAD = 4;
const corners = [new Phaser.Math.Vector2(), new Phaser.Math.Vector2()];

export const HOVER_GLOW_KEY = "HoverGlow";

export type GlowTarget = Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;

/**
 * Glow pipelines are pooled per game and moved between sprites:
 * `setPostPipeline` would build (and compile) a fresh pipeline + render
 * target on every hover, and `removePostPipeline` destroys it again. Only a
 * handful glow at once (a hover, or a landscaping selection and its discs),
 * so the pool stays tiny.
 */
type Pool = {
  free: HoverGlowPipeline[];
  inUse: Map<
    GlowTarget,
    { pipeline: HoverGlowPipeline; onDestroy: () => void }
  >;
};
const pools = new WeakMap<Phaser.Game, Pool>();

type PipelineHost = GlowTarget & {
  postPipelines: Phaser.Renderer.WebGL.Pipelines.PostFXPipeline[];
  hasPostPipeline: boolean;
};

function acquire(scene: Phaser.Scene): HoverGlowPipeline | undefined {
  const renderer = scene.game.renderer;
  if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return;
  let pool = pools.get(scene.game);
  if (!pool) {
    pool = { free: [], inUse: new Map() };
    pools.set(scene.game, pool);
  }
  const pooled = pool.free.pop();
  if (pooled) return pooled;
  if (!renderer.pipelines.postPipelineClasses.has(HOVER_GLOW_KEY)) {
    renderer.pipelines.addPostPipeline(HOVER_GLOW_KEY, HoverGlowPipeline);
  }
  const pipeline = renderer.pipelines.getPostPipeline(HOVER_GLOW_KEY);
  return pipeline instanceof HoverGlowPipeline ? pipeline : undefined;
}

function release(game: Phaser.Game, target: GlowTarget) {
  const pool = pools.get(game);
  const entry = pool?.inUse.get(target);
  if (!pool || !entry) return;
  pool.inUse.delete(target);
  target.off("destroy", entry.onDestroy);
  const host = target as PipelineHost;
  if (host.postPipelines) {
    const i = host.postPipelines.indexOf(entry.pipeline);
    if (i >= 0) host.postPipelines.splice(i, 1);
    host.hasPostPipeline = host.postPipelines.length > 0;
  }
  entry.pipeline.gameObject = null as unknown as Phaser.GameObjects.GameObject;
  pool.free.push(entry.pipeline);
}

export function applyHoverGlow(scene: Phaser.Scene, target: GlowTarget) {
  if (!target.active) return;
  if (pools.get(scene.game)?.inUse.has(target)) return;
  const pipeline = acquire(scene);
  if (!pipeline) return;
  // Room for the rim to draw just outside the sprite's own quad.
  target.postFX?.setPadding(1);
  const host = target as PipelineHost;
  host.postPipelines.push(pipeline);
  host.hasPostPipeline = true;
  pipeline.gameObject = target;
  const game = scene.game;
  // Hand the pipeline back before the sprite's own destroy tears down its
  // pipelines (DESTROY is emitted first), which would destroy a pooled one.
  const onDestroy = () => release(game, target);
  target.once("destroy", onDestroy);
  pools.get(game)?.inUse.set(target, { pipeline, onDestroy });
}

export function clearHoverGlow(target: GlowTarget) {
  const game = target.scene?.game;
  if (game) release(game, target);
}
