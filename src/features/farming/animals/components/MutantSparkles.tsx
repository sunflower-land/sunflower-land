import React from "react";
import classNames from "classnames";

import sparkleSheet from "assets/animals/mutant_sparkle.png";
const FRAME_WIDTH = 20;
const FRAME_HEIGHT = 19;

interface BurstProps {
  /** Rendered width of the sprite in pixels */
  width: number;
  /** Seconds for one loop. Vary it so bursts don't twinkle in unison */
  duration: number;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * A looping burst of vibrant pixel sparkles.
 */
export const SparkleBurst: React.FC<BurstProps> = ({
  width,
  duration,
  className,
  style,
}) => (
  <div
    className={classNames("sparkle-burst", className)}
    style={
      {
        "--sparkle-frame-width": `${width}px`,
        width: `${width}px`,
        height: `${(width * FRAME_HEIGHT) / FRAME_WIDTH}px`,
        backgroundImage: `url(${sparkleSheet})`,
        animationDuration: `${duration}s`,
        ...style,
      } as React.CSSProperties
    }
  />
);
