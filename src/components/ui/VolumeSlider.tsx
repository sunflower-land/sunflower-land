import React from "react";
import classNames from "classnames";
import { SUNNYSIDE } from "assets/sunnyside";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { progressBarBorderStyle } from "features/game/lib/style";
import { PROGRESS_COLORS } from "./ProgressBar";

// In game pixels
const TRACK_HEIGHT = 7;
const KNOB_WIDTH = 7;
const KNOB_HEIGHT = 10;

interface Props {
  /** From 0 to 1 */
  volume: number;
  onChange: (volume: number) => void;
  /** The player let go of the slider, or of a key that moved it. */
  onRelease?: () => void;
  label: string;
  /** Sets the slider's width, e.g. "w-1/2". Defaults to the full width. */
  className?: string;
}

/**
 * A volume slider drawn with the game's progress bar and button art.
 * A transparent native range input sits on top, so dragging, tapping and
 * keyboard input all work as usual.
 */
export const VolumeSlider: React.FC<Props> = ({
  volume,
  onChange,
  onRelease,
  label,
  className = "w-full",
}) => {
  const percentage = Math.round(volume * 100);
  const { color, backgroundColor } = PROGRESS_COLORS.progress;

  return (
    <div
      className={classNames("relative flex items-center", className)}
      style={{
        height: `${PIXEL_SCALE * KNOB_HEIGHT}px`,
      }}
    >
      {/* Track */}
      <div
        className="w-full"
        style={{
          ...progressBarBorderStyle,
          height: `${PIXEL_SCALE * TRACK_HEIGHT}px`,
          backgroundColor,
        }}
      >
        <div
          className="h-full"
          style={{ backgroundColor: color, width: `${percentage}%` }}
        />
      </div>

      {/* Knob */}
      <div
        className="absolute pointer-events-none"
        style={{
          top: 0,
          left: `calc((100% - ${PIXEL_SCALE * KNOB_WIDTH}px) * ${volume})`,
          width: `${PIXEL_SCALE * KNOB_WIDTH}px`,
          height: `${PIXEL_SCALE * KNOB_HEIGHT}px`,
          borderStyle: "solid",
          borderWidth: `8px 8px 10px 8px`,
          borderImage: `url(${SUNNYSIDE.ui.primaryButton}) 3 3 4 3 fill`,
          imageRendering: "pixelated",
          borderImageRepeat: "stretch",
        }}
      />

      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={percentage}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        onPointerUp={onRelease}
        onKeyUp={(e) => /^(Arrow|Page|Home|End)/.test(e.key) && onRelease?.()}
        aria-label={label}
        className="absolute inset-0 w-full h-full m-0 opacity-0 cursor-pointer"
      />
    </div>
  );
};
