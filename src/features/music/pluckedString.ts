/**
 * A plucked string, modelled rather than imitated.
 *
 * An oscillator through a closing filter is the outline of a pluck; this
 * is the mechanism. A burst of noise - the finger leaving the string -
 * goes round a delay line one period long, and every trip a little of
 * its top end and a little of its level is lost. What comes out has what
 * a real string has and a synth patch does not: every harmonic dying at
 * its own rate, the bright ones first, and no two plucks alike.
 *
 * Pure: samples in, samples out, no audio context. The synth renders a
 * note once and keeps the buffer.
 */

export interface StringSpec {
  /** Seconds for the note to ring down by 60 dB. */
  decaySeconds: number;
  /** 0-0.5: how much top end each trip round the string loses. Steel is
   *  low, nylon and gut are high. */
  damping: number;
  /** 0-1: how much top end the pluck itself has - a nail against the
   *  pad of a finger. */
  pluckBrightness: number;
  /** 0-0.5: where along the string it is plucked. The harmonics with a
   *  node there go missing, which is the hollow in a real pluck. */
  pluckPosition: number;
}

const SILENCE = 0.001;
const TAIL_FADE_S = 0.04;

/** An allpass this close to a whole sample rings; borrow a sample from
 *  the delay line instead. */
const MIN_FRACTION = 0.1;

export function renderPluckedString(
  sampleRate: number,
  hz: number,
  spec: StringSpec,
  random: () => number,
): Float32Array {
  // The loop must be exactly one period long or the note is out of tune,
  // and a period is rarely a whole number of samples. The damping filter
  // already delays by `damping` samples; an allpass makes up the rest.
  const loopSamples = sampleRate / hz - spec.damping;
  let wholeSamples = Math.floor(loopSamples);
  let fraction = loopSamples - wholeSamples;

  if (fraction < MIN_FRACTION) {
    wholeSamples -= 1;
    fraction += 1;
  }

  const allpass = (1 - fraction) / (1 + fraction);
  const lossPerTrip = SILENCE ** (1 / (hz * spec.decaySeconds));
  const string = pluck(wholeSamples, spec, random);
  const output = new Float32Array(Math.floor(sampleRate * spec.decaySeconds));

  let position = 0;
  let previousSample = 0;
  let allpassIn = 0;
  let allpassOut = 0;

  for (let i = 0; i < output.length; i++) {
    const sample = string[position];
    const damped = (1 - spec.damping) * sample + spec.damping * previousSample;
    const tuned = allpass * damped + allpassIn - allpass * allpassOut;

    previousSample = sample;
    allpassIn = damped;
    allpassOut = tuned;
    output[i] = sample;
    string[position] = tuned * lossPerTrip;
    position = (position + 1) % wholeSamples;
  }

  fadeTail(output, Math.floor(sampleRate * TAIL_FADE_S));
  return output;
}

/** The string's shape at the moment it is let go. */
function pluck(
  length: number,
  spec: StringSpec,
  random: () => number,
): Float32Array {
  const burst = new Float32Array(length);
  const smoothing = 1 - spec.pluckBrightness;
  let smoothed = 0;

  for (let i = 0; i < length; i++) {
    smoothed = smoothed * smoothing + (random() * 2 - 1) * (1 - smoothing);
    burst[i] = smoothed;
  }

  const offset = Math.max(1, Math.round(length * spec.pluckPosition));
  const shaped = new Float32Array(length);
  let mean = 0;

  for (let i = 0; i < length; i++) {
    shaped[i] = burst[i] - burst[(i + length - offset) % length];
    mean += shaped[i] / length;
  }

  let peak = 0;

  for (let i = 0; i < length; i++) {
    shaped[i] -= mean;
    peak = Math.max(peak, Math.abs(shaped[i]));
  }

  if (peak > 0) for (let i = 0; i < length; i++) shaped[i] /= peak;

  return shaped;
}

function fadeTail(samples: Float32Array, fadeSamples: number): void {
  const start = samples.length - fadeSamples;

  for (let i = Math.max(0, start); i < samples.length; i++) {
    samples[i] *= (samples.length - i) / fadeSamples;
  }
}
