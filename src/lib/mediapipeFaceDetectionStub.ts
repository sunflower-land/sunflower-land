/**
 * Stands in for `@mediapipe/face_detection` (aliased in vite.config.ts).
 *
 * `@tensorflow-models/face-detection` imports it by name, but the package is a
 * plain script with no exports, which fails the Vite 8 build. The liveness
 * detector only uses the `tfjs` runtime, so this class is never constructed.
 */
export class FaceDetection {
  constructor() {
    throw new Error("The mediapipe face detection runtime is not bundled");
  }
}
