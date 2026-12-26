import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type {} from "vite-plus/test/jsdom";
import { installPenInput } from "./penInput";

describe("installPenInput", () => {
  // jsdom only accepts its own window as an event's `view`, and Vitest's
  // `window` is the Node global.
  vi.stubGlobal("window", jsdom.window);

  const canvas = document.createElement("canvas");
  document.body.appendChild(canvas);
  installPenInput(canvas);

  const heard: string[] = [];
  for (const type of ["mousedown", "mouseup", "touchstart", "touchend"]) {
    canvas.addEventListener(type, () => heard.push(type));
  }

  // jsdom has no PointerEvent, and its TouchEvent takes no touches.
  const pointer = (type: string, pointerType: string, pointerId: number) =>
    canvas.dispatchEvent(
      Object.assign(new MouseEvent(type, { bubbles: true }), {
        pointerType,
        pointerId,
      }),
    );
  const touch = (type: string, identifier: number) =>
    canvas.dispatchEvent(
      Object.assign(new Event(type, { bubbles: true }), {
        changedTouches: [{ identifier }],
      }),
    );

  beforeEach(() => {
    heard.length = 0;
  });

  it("sends a pen tap as a mouse only, where touches have no touchType", () => {
    pointer("pointerdown", "pen", 1);
    touch("touchstart", 0);
    pointer("pointerup", "pen", 1);
    touch("touchend", 0);

    expect(heard).toEqual(["mousedown", "mouseup"]);
  });

  it("leaves a finger tap after a pen tap alone", () => {
    pointer("pointerdown", "pen", 1);
    touch("touchstart", 0);
    pointer("pointerup", "pen", 1);
    touch("touchend", 0);
    heard.length = 0;

    // The browser reuses the pen's touch identifier.
    pointer("pointerdown", "touch", 2);
    touch("touchstart", 0);
    pointer("pointerup", "touch", 2);
    touch("touchend", 0);

    expect(heard).toEqual(["touchstart", "touchend"]);
  });
});
