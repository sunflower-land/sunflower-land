import type Phaser from "phaser";
import { FONT_CHANGE_EVENT } from "lib/utils/fonts";
import { retierUiText, trackUiText, uiFontPx } from "./uiFont";

const fakeText = () =>
  ({
    active: true,
    setFontFamily: jest.fn(),
    setFontSize: jest.fn(),
    once: jest.fn(),
  }) as unknown as Phaser.GameObjects.Text & {
    setFontSize: jest.Mock;
  };

describe("trackUiText", () => {
  it("restyles a re-tiered text at its new tier on a Settings font change", () => {
    const text = fakeText();
    trackUiText(text, "xxs");

    // The viewport crossed the phone/desktop width [setNameTagScale]
    retierUiText(text, "xs");
    window.dispatchEvent(new Event(FONT_CHANGE_EVENT));

    expect(text.setFontSize).toHaveBeenLastCalledWith(`${uiFontPx("xs")}px`);
  });
});
