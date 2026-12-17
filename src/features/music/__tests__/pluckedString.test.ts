import { createRng } from "../composer";
import { renderPluckedString, type StringSpec } from "../pluckedString";

const SAMPLE_RATE = 44100;

const NYLON: StringSpec = {
  decaySeconds: 2,
  damping: 0.3,
  pluckBrightness: 0.6,
  pluckPosition: 0.18,
};

const midiToHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** The lag at which a stretch of the note best matches itself: its
 *  period, refined between samples by fitting a parabola to the peak. */
function measuredHz(samples: Float32Array, expectedHz: number): number {
  const start = Math.floor(SAMPLE_RATE * 0.1);
  const window = Math.floor(SAMPLE_RATE * 0.2);
  const expectedLag = SAMPLE_RATE / expectedHz;

  const correlation = (lag: number) => {
    let sum = 0;
    for (let i = start; i < start + window; i++)
      sum += samples[i] * samples[i + lag];
    return sum;
  };

  let bestLag = 0;
  let best = -Infinity;

  for (
    let lag = Math.floor(expectedLag * 0.9);
    lag <= Math.ceil(expectedLag * 1.1);
    lag++
  ) {
    const value = correlation(lag);
    if (value <= best) continue;

    best = value;
    bestLag = lag;
  }

  const before = correlation(bestLag - 1);
  const after = correlation(bestLag + 1);
  const shift = (before - after) / (2 * (before - 2 * best + after));

  return SAMPLE_RATE / (bestLag + shift);
}

const centsBetween = (a: number, b: number) => 1200 * Math.log2(a / b);

const rms = (samples: Float32Array, fromS: number, toS: number) => {
  const from = Math.floor(fromS * SAMPLE_RATE);
  const to = Math.floor(toS * SAMPLE_RATE);
  let sum = 0;

  for (let i = from; i < to; i++) sum += samples[i] * samples[i];

  return Math.sqrt(sum / (to - from));
};

describe("renderPluckedString", () => {
  it.each([40, 52, 64, 76, 88])("plays midi %i in tune", (midi) => {
    const hz = midiToHz(midi);
    const note = renderPluckedString(SAMPLE_RATE, hz, NYLON, createRng(midi));

    expect(Math.abs(centsBetween(measuredHz(note, hz), hz))).toBeLessThan(3);
  });

  it("rings down over its decay and ends on silence", () => {
    const note = renderPluckedString(
      SAMPLE_RATE,
      midiToHz(57),
      NYLON,
      createRng(1),
    );

    expect(note.length).toBe(SAMPLE_RATE * NYLON.decaySeconds);
    expect(rms(note, 0, 0.1)).toBeGreaterThan(rms(note, 0.9, 1) * 4);
    expect(rms(note, 0.9, 1)).toBeGreaterThan(rms(note, 1.8, 1.9) * 4);
    expect(note[note.length - 1]).toBeCloseTo(0, 4);
  });

  it("never leaves the range it was plucked in", () => {
    const note = renderPluckedString(
      SAMPLE_RATE,
      midiToHz(33),
      NYLON,
      createRng(2),
    );

    expect(
      note.every(
        (sample) => Number.isFinite(sample) && Math.abs(sample) <= 1.5,
      ),
    ).toBe(true);
  });

  it("plucks no two notes alike, and the same seed the same way", () => {
    const hz = midiToHz(60);
    const first = renderPluckedString(SAMPLE_RATE, hz, NYLON, createRng(3));
    const again = renderPluckedString(SAMPLE_RATE, hz, NYLON, createRng(3));
    const other = renderPluckedString(SAMPLE_RATE, hz, NYLON, createRng(4));

    expect(again).toEqual(first);
    expect(other).not.toEqual(first);
  });
});
