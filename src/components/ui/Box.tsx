import React, { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import classNames from "classnames";
import type Decimal from "decimal.js-light";

import { Label, type LabelType } from "./Label";
import { useLongPress } from "lib/utils/hooks/useLongPress";
import { setPrecision } from "lib/utils/formatNumber";
import { isMobile } from "mobile-device-detect";
import { pixelDarkBorderStyle } from "features/game/lib/style";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { SquareIcon } from "./SquareIcon";
import { SUNNYSIDE } from "assets/sunnyside";
import { type ProgressType, ResizableBar } from "./ProgressBar";
import { CountLabel } from "./CountLabel";

const LABEL_RIGHT_SHIFT_PX = -5 * PIXEL_SCALE;
const LABEL_TOP_SHIFT_PX = -5 * PIXEL_SCALE;
const INNER_CANVAS_WIDTH = 13.7;

export interface BoxProps {
  hideCount?: boolean;
  image?: string;
  secondaryImage?: string;
  isSelected?: boolean;
  count?: Decimal;
  countLabelType?: LabelType;
  onClick?: () => void;
  buttonLabel?: string;
  disabled?: boolean;
  locked?: boolean;
  /**
   * The player is missing something this item requires (coins, ingredients).
   * Darkens the box background while keeping it clickable so the player can
   * still open it and see what is missing.
   */
  missingRequirements?: boolean;
  canBeLongPressed?: boolean;
  /**
   * This can be used a different icon when there is no count passed in.
   * It will be placed in the top right corner of the box.
   */
  alternateIcon?: string;
  /**
   * When an NFT is minted it enters into a cooldown period where is cannot be withdrawn from the farm. We communicate
   * this as if the NFT is under construction.
   */
  cooldownInProgress?: boolean;
  showOverlay?: boolean;
  overlayIcon?: React.ReactNode;
  className?: string;
  iconClassName?: string;
  /**
   * The ref for the parent div of the boxes.
   * Used for shifting the item count label if it will be outside of the parent div.
   * Only need to set if div is scrollable.
   * Otherwise leave this unset so the shifting is done if the label is outside the viewport.
   */
  parentDivRef?: React.RefObject<HTMLElement | null>;
  /**
   * progress bar for the box, replaces the bottom left and bottom right
   */
  progress?: {
    label?: string;
    percentage: number;
    type: ProgressType;
  };
  onDragOver?: (e: React.DragEvent<HTMLDivElement>) => void;
  onDrop?: (e: React.DragEvent<HTMLDivElement>) => void;
  onPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
  style?: React.CSSProperties;
  /**
   * Custom content to show inside the box (e.g. Bumpkin).
   * When provided, this is shown instead of the image.
   */
  children?: React.ReactNode;
  /**
   * Optional short label shown above the box on mouse hover.
   */
  tooltip?: string;
}

export const Box: React.FC<BoxProps> = ({
  hideCount = false,
  image,
  secondaryImage,
  isSelected,
  count,
  countLabelType = "default",
  onClick,
  buttonLabel,
  disabled,
  locked,
  missingRequirements = false,
  canBeLongPressed,
  cooldownInProgress,
  showOverlay = false,
  overlayIcon,
  className = "",
  iconClassName = "",
  parentDivRef,
  alternateIcon,
  progress,
  onDragOver,
  onDrop,
  onPointerDown,
  style,
  children,
  tooltip,
}) => {
  const [isHover, setIsHover] = useState(false);
  const [tooltipPosition, setTooltipPosition] = useState<
    { left: number; top: number } | undefined
  >();
  const boxRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!isHover || !tooltip || !boxRef.current || !tooltipRef.current) return;

    const boxRect = boxRef.current.getBoundingClientRect();
    const tooltipRect = tooltipRef.current.getBoundingClientRect();
    const viewportPadding = PIXEL_SCALE * 2;
    const preferredLeft = boxRect.left + boxRect.width / 2;
    const left = Math.min(
      Math.max(preferredLeft, viewportPadding + tooltipRect.width / 2),
      window.innerWidth - viewportPadding - tooltipRect.width / 2,
    );

    setTooltipPosition({
      left,
      top: boxRect.top - PIXEL_SCALE,
    });
  }, [isHover, tooltip]);

  const precisionCount = setPrecision(count ?? 0, 2);

  const canClick = !locked && !disabled && !!onClick;
  const isKeyboardButton = canClick && !!buttonLabel;

  const longPressEvents = useLongPress(
    () => (canClick ? onClick?.() : undefined),
    precisionCount,
    {
      delay: 500,
      interval: 20,
    },
  );

  const clickEvents = canBeLongPressed
    ? longPressEvents
    : { onClick: canClick ? onClick : undefined };

  const showCountLabel = !locked && !hideCount && precisionCount.greaterThan(0);

  return (
    <div
      ref={boxRef}
      className={`relative ${className}`}
      onMouseEnter={() => {
        setTooltipPosition(undefined);
        setIsHover(true);
      }}
      onMouseLeave={() => {
        setIsHover(false);
        setTooltipPosition(undefined);
      }}
      onPointerDown={onPointerDown}
      style={style}
    >
      <div
        className={classNames("relative", {
          "bg-brown-700": missingRequirements && !disabled,
          "bg-brown-600": !missingRequirements || disabled,
          "cursor-not-allowed opacity-75": disabled,
          "cursor-pointer": canClick,
        })}
        {...clickEvents}
        role={isKeyboardButton ? "button" : undefined}
        tabIndex={isKeyboardButton ? 0 : undefined}
        aria-label={isKeyboardButton ? buttonLabel : undefined}
        aria-pressed={isKeyboardButton ? isSelected : undefined}
        onKeyDown={
          isKeyboardButton
            ? (event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  if (!event.repeat) onClick?.();
                }
              }
            : undefined
        }
        style={{
          width: `${PIXEL_SCALE * (INNER_CANVAS_WIDTH + 4)}px`,
          height: `${PIXEL_SCALE * (INNER_CANVAS_WIDTH + 4)}px`,
          marginTop: `${PIXEL_SCALE * 3}px`,
          marginBottom: `${PIXEL_SCALE * 2}px`,
          marginLeft: `${PIXEL_SCALE * 2}px`,
          marginRight: `${PIXEL_SCALE * 3}px`,
          ...pixelDarkBorderStyle,
        }}
        onDragOver={onDragOver}
        onDrop={onDrop}
      >
        <div
          className={classNames(
            "absolute flex justify-center items-center w-full h-full",
            {
              "opacity-75": locked,
            },
          )}
        >
          {children ??
            (image && (
              <SquareIcon
                icon={image}
                width={INNER_CANVAS_WIDTH}
                className={iconClassName}
              />
            ))}
          {secondaryImage && (
            <img
              src={secondaryImage}
              className="absolute right-0 bottom-0 w-1/2 h-1/2 object-contain"
              alt="crop"
            />
          )}
        </div>

        {/* Cool down in process overlay */}
        {!locked && cooldownInProgress && (
          <>
            <div className="absolute flex justify-center w-full h-full pointer-events-none">
              <div className="absolute object-contain bg-overlay-white w-full h-full opacity-50" />
              <img
                src={SUNNYSIDE.icons.timer}
                alt="item in cooldown period"
                className="relative object-contain"
                style={{
                  width: `${PIXEL_SCALE * 8}px`,
                }}
              />
            </div>
          </>
        )}

        {/* Locked icon */}
        {locked && (
          <img
            src={
              cooldownInProgress
                ? SUNNYSIDE.icons.timer
                : SUNNYSIDE.icons.cancel
            }
            className="absolute z-20"
            style={{
              right: `${PIXEL_SCALE * (cooldownInProgress ? -5 : -6)}px`,
              top: `${PIXEL_SCALE * (cooldownInProgress ? -6 : -6)}px`,
              width: `${PIXEL_SCALE * (cooldownInProgress ? 8 : 11)}px`,
            }}
          />
        )}

        {/* Count label */}
        {showCountLabel && (
          <CountLabel
            isHover={isHover}
            count={precisionCount}
            labelType={countLabelType}
            rightShiftPx={LABEL_RIGHT_SHIFT_PX}
            topShiftPx={LABEL_TOP_SHIFT_PX}
            parentDivRef={parentDivRef}
          />
        )}

        {/** Show alternate Icon */}
        {!showCountLabel && alternateIcon && (
          <CountLabel
            isHover={isHover}
            count={precisionCount}
            labelType={countLabelType}
            rightShiftPx={LABEL_RIGHT_SHIFT_PX}
            topShiftPx={LABEL_TOP_SHIFT_PX}
            parentDivRef={parentDivRef}
          />
        )}

        {/** Overlay icon */}
        {showOverlay && (
          <div className="absolute flex justify-center w-full h-full pointer-events-none">
            <div className="absolute object-contain bg-overlay-white w-full h-full opacity-50" />
            {overlayIcon}
          </div>
        )}

        {progress && (
          <div
            className="absolute flex flex-col items-center"
            style={{
              top: `${PIXEL_SCALE * INNER_CANVAS_WIDTH}px`,
              left: `-5px`,
            }}
          >
            <ResizableBar
              percentage={progress.percentage}
              type={progress.type}
              outerDimensions={{
                width: INNER_CANVAS_WIDTH + 4,
                height: 7,
              }}
            />
          </div>
        )}
      </div>

      {/** Selected / hover indicator */}
      {(isSelected || (isHover && !isMobile)) && canClick && (
        <>
          {/* {!progress && ( */}
          <>
            <img
              className="absolute pointer-events-none"
              src={SUNNYSIDE.ui.selectBoxBL}
              style={{
                top: `${PIXEL_SCALE * INNER_CANVAS_WIDTH}px`,
                left: `${PIXEL_SCALE * 0}px`,
                width: `${PIXEL_SCALE * 8}px`,
              }}
            />
            <img
              className="absolute pointer-events-none"
              src={SUNNYSIDE.ui.selectBoxBR}
              style={{
                top: `${PIXEL_SCALE * INNER_CANVAS_WIDTH}px`,
                left: `${PIXEL_SCALE * INNER_CANVAS_WIDTH}px`,
                width: `${PIXEL_SCALE * 8}px`,
              }}
            />
          </>
          {/* )} */}

          <img
            className="absolute pointer-events-none"
            src={SUNNYSIDE.ui.selectBoxTL}
            style={{
              top: `${PIXEL_SCALE * 1}px`,
              left: `${PIXEL_SCALE * 0}px`,
              width: `${PIXEL_SCALE * 8}px`,
            }}
          />
          <img
            className="absolute pointer-events-none"
            src={SUNNYSIDE.ui.selectBoxTR}
            style={{
              top: `${PIXEL_SCALE * 1}px`,
              left: `${PIXEL_SCALE * INNER_CANVAS_WIDTH}px`,
              width: `${PIXEL_SCALE * 8}px`,
            }}
          />
        </>
      )}
      {progress?.label && (
        <div className="flex justify-center pt-2">
          <span className="text-xxs whitespace-nowrap">{progress.label}</span>
        </div>
      )}
      {isHover &&
        !isMobile &&
        tooltip &&
        createPortal(
          <div
            ref={tooltipRef}
            className="fixed z-[9999] pointer-events-none"
            style={{
              left: tooltipPosition?.left ?? 0,
              top: tooltipPosition?.top ?? 0,
              transform: "translate(-50%, -100%)",
              visibility: tooltipPosition ? "visible" : "hidden",
            }}
          >
            <Label
              type="default"
              className="text-xxs whitespace-normal break-words text-center"
              style={{
                boxSizing: "border-box",
                maxWidth: `calc(100vw - ${PIXEL_SCALE * 4}px)`,
              }}
            >
              {tooltip}
            </Label>
          </div>,
          document.body,
        )}
    </div>
  );
};
