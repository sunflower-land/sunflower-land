import React, { useRef } from "react";
import classnames from "classnames";
import Decimal from "decimal.js-light";
import { useSound } from "lib/utils/hooks/useSound";
import { SUNNYSIDE } from "assets/sunnyside";

import secondaryButton from "assets/ui/secondary_button.png";

import { useLongPress } from "lib/utils/hooks/useLongPress";
import { PIXEL_SCALE } from "features/game/lib/constants";

interface Props {
  onClick?: (event: React.MouseEvent<HTMLButtonElement, MouseEvent>) => void;
  disabled?: boolean;
  className?: string;
  type?: "button" | "submit" | undefined;
  "aria-label"?: string;

  // Word for primary or secondary
  variant?: "primary" | "secondary";

  longPress?: boolean;
  longPressInterval?: number;
  contentAlign?: "start" | "center" | "end";
  /** Focus on mount, e.g. a confirm step's primary action (Enter confirms). */
  autoFocus?: boolean;
}
export const Button: React.FC<React.PropsWithChildren<Props>> = ({
  children,
  onClick,
  disabled,
  className,
  type,
  longPress = false,
  longPressInterval = 50,
  variant = "primary",
  contentAlign = "center",
  "aria-label": ariaLabel,
  autoFocus,
}) => {
  const button = useSound("button");

  // A held button fires over and over: only the first fire of a press clicks
  const hasClicked = useRef(false);
  const repeat = useLongPress(
    (e) => {
      if (disabled) return;

      if (!hasClicked.current) button.play();
      hasClicked.current = true;
      onClick?.(e as React.MouseEvent<HTMLButtonElement, MouseEvent>);
    },
    new Decimal(1000000),
    {
      delay: 500,
      interval: longPressInterval,
    },
  );
  const longPressEvents = {
    ...repeat,
    onMouseDown: (e: React.MouseEvent) => {
      hasClicked.current = false;
      repeat.onMouseDown(e);
    },
    onTouchStart: (e: React.TouchEvent) => {
      hasClicked.current = false;
      repeat.onTouchStart(e);
    },
  };

  const onClickWithSound = (
    event: React.MouseEvent<HTMLButtonElement, MouseEvent>,
  ) => {
    button.play();
    onClick?.(event);
  };

  const clickEvents = longPress
    ? longPressEvents
    : { onClick: !disabled ? onClickWithSound : undefined };

  const buttonImage =
    variant === "primary" ? SUNNYSIDE.ui.primaryButton : secondaryButton;
  const buttonPressedImage =
    variant === "primary" ? SUNNYSIDE.ui.primaryButtonPressed : secondaryButton;

  const buttonVariables = {
    "--button-image": `url(${buttonImage})`,
    "--button-pressed-image": `url(${buttonPressedImage})`,
  };
  return (
    <>
      <button
        className={classnames(
          `p-1 text-sm object-contain justify-center items-center hover:brightness-90 cursor-pointer flex disabled:opacity-50 [border-image:var(--button-image)_3_3_4_3_fill] active:[border-image:var(--button-pressed-image)_3_3_4_3_fill] transition-transform active:scale-[0.99]`,
          !className?.match(/\bw-/g) && "w-full",
          className,
          { "cursor-not-allowed": disabled },
        )}
        aria-label={ariaLabel}
        type={type}
        disabled={disabled}
        autoFocus={autoFocus}
        style={{
          ...buttonVariables,
          borderStyle: "solid",
          borderWidth: `8px 8px 10px 8px`,
          imageRendering: "pixelated",
          borderImageRepeat: "stretch",
          borderRadius: `${PIXEL_SCALE * 5}px`,
        }}
        {...clickEvents}
      >
        <div className={`mb-1 w-full flex justify-${contentAlign}`}>
          {children}
        </div>
      </button>
    </>
  );
};
