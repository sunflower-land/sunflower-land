import { SUNNYSIDE } from "assets/sunnyside";
import { RoundButton } from "components/ui/RoundButton";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { useSound } from "lib/utils/hooks/useSound";
import React from "react";
import classnames from "classnames";

export const BasketButton: React.FC<{
  onClick: () => void;
  pulse?: boolean;
  /** A pulsing hand pointing at the button. */
  helper?: boolean;
}> = ({ onClick, pulse, helper }) => {
  const inventory = useSound("inventory");
  return (
    <RoundButton
      onClick={() => {
        inventory.play();
        onClick();
      }}
      className="mb-2"
    >
      <img
        src={SUNNYSIDE.icons.basket}
        className={classnames("absolute group-active:translate-y-[2px]", {
          "animate-pulsate": pulse,
        })}
        style={{
          top: `${PIXEL_SCALE * 5}px`,
          left: `${PIXEL_SCALE * 5}px`,
          width: `${PIXEL_SCALE * 12}px`,
        }}
      />
      {/* Hangs off the bottom-left: the button sits on the screen's edge */}
      {helper && (
        <img
          className="absolute z-30 animate-pulsate pointer-events-none"
          src={SUNNYSIDE.icons.click_icon}
          style={{
            width: `${PIXEL_SCALE * 14}px`,
            left: `${PIXEL_SCALE * -6}px`,
            bottom: `${PIXEL_SCALE * -4}px`,
          }}
        />
      )}
    </RoundButton>
  );
};
