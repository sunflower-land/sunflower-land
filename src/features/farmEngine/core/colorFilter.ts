import Phaser from "phaser";

/**
 * CSS `grayscale()` / `saturate()` on a sprite, drawn in the sprite's own
 * batch pass.
 *
 * This used to be `preFX.addColorMatrix()`. Phaser's preFX needs a pool of
 * render targets that it allocates at boot for every 32 px step below the
 * canvas's short side, each with a depth-stencil buffer: 75 targets on a
 * phone and 171 on a desktop, hundreds of MB of GPU memory for the ~10
 * spent or rubbed collectibles that used it. The engine now boots with
 * `disablePreFX`, so the effect is a plain single-texture pipeline whose
 * fragment shader applies the colour matrix. No render target, no extra
 * pass; the object only leaves the shared batch while it is drawn.
 *
 * Do not call `preFX.addColorMatrix()` with preFX disabled: it points the
 * object at a pipeline that does not exist and the render loop throws.
 */

/** Filter Effects spec luminance weights, as the DOM's filters use. */
const R = 0.213;
const G = 0.715;
const B = 0.072;

/** CSS `saturate(s)` as a 3x3 matrix, row-major. `s = 0` is grayscale. */
function saturateRows(s: number): number[][] {
  return [
    [R + (1 - R) * s, G - G * s, B - B * s],
    [R - R * s, G + (1 - G) * s, B - B * s],
    [R - R * s, G - G * s, B + (1 - B) * s],
  ];
}

/** CSS `grayscale(100%)` uses the spec's grayscale weights, not saturate's. */
const GRAYSCALE_ROWS = [
  [0.2126, 0.7152, 0.0722],
  [0.2126, 0.7152, 0.0722],
  [0.2126, 0.7152, 0.0722],
];

const f = (n: number) => n.toFixed(6);

/**
 * Phaser's Single fragment shader with the matrix applied to the texel.
 * Textures are premultiplied and the matrices have no offset column, so the
 * matrix applies to premultiplied colour directly.
 */
function fragShader(rows: number[][]): string {
  // GLSL mat3 is column-major: build it from the columns of `rows`.
  const columns = [0, 1, 2].map(
    (c) => `vec3(${f(rows[0][c])}, ${f(rows[1][c])}, ${f(rows[2][c])})`,
  );
  return `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uMainSampler;
varying vec2 outTexCoord;
varying float outTintEffect;
varying vec4 outTint;

const mat3 FILTER = mat3(${columns.join(", ")});

void main ()
{
    vec4 texture = texture2D(uMainSampler, outTexCoord);
    texture.rgb = clamp(FILTER * texture.rgb, 0.0, texture.a);
    vec4 texel = vec4(outTint.bgr * outTint.a, outTint.a);
    vec4 color = texture * texel;
    if (outTintEffect == 1.0)
    {
        color.rgb = mix(texture.rgb, outTint.bgr * outTint.a, texture.a);
    }
    else if (outTintEffect == 2.0)
    {
        color = texel;
    }
    gl_FragColor = color;
}
`;
}

export type ColorFilter = "grayscale" | "saturate50";

const FILTERS: Record<ColorFilter, { key: string; rows: number[][] }> = {
  grayscale: { key: "CssGrayscale", rows: GRAYSCALE_ROWS },
  saturate50: { key: "CssSaturate50", rows: saturateRows(0.5) },
};

type FilterTarget = Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;

/** Draw `target` through a CSS colour filter until `clearColorFilter`. */
export function applyColorFilter(target: FilterTarget, filter: ColorFilter) {
  const renderer = target.scene.game.renderer;
  if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return;
  const { key, rows } = FILTERS[filter];
  if (!renderer.pipelines.has(key)) {
    renderer.pipelines.add(
      key,
      new Phaser.Renderer.WebGL.Pipelines.SinglePipeline({
        game: target.scene.game,
        name: key,
        fragShader: fragShader(rows),
      }),
    );
  }
  target.setPipeline(key);
}

export function clearColorFilter(target: FilterTarget) {
  target.resetPipeline();
}
