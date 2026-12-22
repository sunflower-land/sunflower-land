/* eslint-disable @typescript-eslint/no-empty-function */
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-nocheck

/**
 * https://github.com/danilosetra/react-responsive-spritesheet/blob/master/src/js/Spritesheet.js
 * Implementation of this package which is no longer maintained
 */
import React from "react";
import PropTypes from "prop-types";
import { randomID } from "lib/utils/random";

export declare class SpriteSheetInstance extends React.Component<Props> {
  play(): void;
  pause(): void;
  goToAndPlay(frame: number): void;
  goToAndPause(frame: number): void;
  setStartAt(frame: number): void;
  setEndAt(frame: number): void;
  setFps(fps: number): void;
  setDirection(direction: Direction): void;
  getInfo(type: NumberInfoType): number;
  getInfo(type: BooleanInfoType): boolean;
  getInfo(type: "direction"): Direction;
}

export type Callback = (spritesheet: SpriteSheetInstance) => void;
export type Direction = "forward" | "rewind";
export type NumberInfoType =
  | "frame"
  | "fps"
  | "steps"
  | "width"
  | "height"
  | "scale"
  | "completeLoopCycles";
export type BooleanInfoType = "isPlaying" | "isPaused";

export interface Props {
  className?: string;
  style?: CSS.Properties;
  image: string;
  widthFrame: number;
  heightFrame: number;
  zoomScale: SpringValue<number>;
  steps: number;
  fps: number;
  direction?: Direction;
  timeout?: number;
  autoplay?: boolean;
  loop?: boolean;
  hiddenWhenPaused?: boolean;
  startAt?: number;
  endAt?: number;
  background?: string;
  backgroundSize?: CSS.Property.BackgroundSize;
  backgroundRepeat?: CSS.Property.BackgroundRepeat;
  backgroundPosition?: CSS.Property.BackgroundPosition;
  getInstance?: Callback;
  onClick?: Callback;
  onDoubleClick?: Callback;
  onMouseMove?: Callback;
  onMouseEnter?: Callback;
  onMouseLeave?: Callback;
  onMouseOver?: Callback;
  onMouseOut?: Callback;
  onMouseDown?: Callback;
  onMouseUp?: Callback;
  onInit?: Callback;
  onResize?: Callback;
  onPlay?: Callback;
  onPause?: Callback;
  onLoopComplete?: Callback;
  onEachFrame?: Callback;
  onEnterFrame?: Array<{
    frame: number;
    callback: () => void;
  }>;
}

class Spritesheet extends React.Component<Props> {
  private spriteRef = React.createRef<HTMLDivElement>();

  constructor(props: Props) {
    super(props);

    const { startAt, endAt, fps, steps, direction, zoomScale } = props;

    this.id = `react-responsive-spritesheet--${randomID()}`;
    this.spriteEl =
      this.spriteElContainer =
      this.spriteElMove =
      this.imageSprite =
      this.cols =
      this.rows =
        null;
    this.intervalSprite = false;
    this.startAt = this.setStartAt(startAt);
    this.endAt = this.setEndAt(endAt);
    this.fps = fps;
    this.steps = steps;
    this.completeLoopCycles = 0;
    this.isPlaying = false;
    this.spriteScale = 1;
    this.zoomScale = zoomScale;
    this.direction = this.setDirection(direction);
    this.frame = this.startAt
      ? this.startAt
      : this.direction === "rewind"
        ? this.steps - 1
        : 0;
  }

  componentDidMount() {
    this.init();
  }

  componentWillUnmount() {
    clearInterval(this.intervalSprite);
    window.removeEventListener("resize", this.resize);
  }

  renderElements = () => {
    const {
      image,
      className,
      style,
      widthFrame,
      heightFrame,
      background,
      backgroundSize,
      backgroundRepeat,
      backgroundPosition,
      onClick,
      onDoubleClick,
      onMouseMove,
      onMouseEnter,
      onMouseLeave,
      onMouseOver,
      onMouseOut,
      onMouseDown,
      onMouseUp,
    } = this.props;

    const containerStyles = {
      position: "relative",
      overflow: "hidden",
      width: `${widthFrame}px`,
      height: `${heightFrame}px`,
      transform: `scale(${this.spriteScale})`,
      transformOrigin: "0 0",
      backgroundImage: `url(${background})`,
      backgroundSize,
      backgroundRepeat,
      backgroundPosition,
    };

    const moveStyles = {
      overflow: "hidden",
      backgroundRepeat: "no-repeat",
      display: "table-cell",
      backgroundImage: `url(${image})`,
      width: `${widthFrame}px`,
      height: `${heightFrame}px`,
      transformOrigin: "0 50%",
    };

    const elMove = React.createElement("div", {
      className: "react-responsive-spritesheet-container__move",
      style: moveStyles,
    });

    const elContainer = React.createElement(
      "div",
      {
        className: "react-responsive-spritesheet-container",
        style: containerStyles,
      },
      elMove,
    );

    const elSprite = React.createElement(
      "div",
      {
        ref: this.spriteRef,
        className: `react-responsive-spritesheet ${this.id} ${className}`,
        style,
        onClick: () => onClick(this.setInstance()),
        onDoubleClick: () => onDoubleClick(this.setInstance()),
        onMouseMove: () => onMouseMove(this.setInstance()),
        onMouseEnter: () => onMouseEnter(this.setInstance()),
        onMouseLeave: () => onMouseLeave(this.setInstance()),
        onMouseOver: () => onMouseOver(this.setInstance()),
        onMouseOut: () => onMouseOut(this.setInstance()),
        onMouseDown: () => onMouseDown(this.setInstance()),
        onMouseUp: () => onMouseUp(this.setInstance()),
      },
      elContainer,
    );

    return elSprite;
  };

  init = () => {
    const { image, widthFrame, heightFrame, autoplay, getInstance, onInit } =
      this.props;

    const imgLoadSprite = new Image();
    imgLoadSprite.src = image;

    this.spriteEl = this.spriteRef.current;
    if (!this.spriteEl) return;

    this.spriteElContainer = this.spriteEl.querySelector(
      ".react-responsive-spritesheet-container",
    );
    this.resize(false);

    imgLoadSprite.onload = () => {
      if (document && document.querySelector(`.${this.id}`)) {
        this.imageSprite = imgLoadSprite;
        this.cols =
          this.imageSprite.width === widthFrame
            ? 1
            : this.imageSprite.width / widthFrame;
        this.rows =
          this.imageSprite.height === heightFrame
            ? 1
            : this.imageSprite.height / heightFrame;

        this.spriteElMove = this.spriteElContainer.querySelector(
          ".react-responsive-spritesheet-container__move",
        );

        window.addEventListener("resize", this.resize);
        this.moveImage(false);

        if (autoplay !== false) this.play(true);

        const instance = this.setInstance();

        getInstance(instance);
        onInit(instance);
      }
    };

    imgLoadSprite.onerror = () => {
      throw new Error(`Failed to load spritesheet image ${imgLoadSprite.src}`);
    };
  };

  resize = (callback = true) => {
    const { widthFrame, onResize } = this.props;
    if (!this.spriteEl || !this.spriteElContainer) return;

    const elementWidth = this.spriteEl.getBoundingClientRect().width;
    // Fallback to an explicit style width if the element has not yet been laid out
    let effectiveWidth = elementWidth;
    if ((!effectiveWidth || Number.isNaN(effectiveWidth)) && this.props.style) {
      const styleWidth = this.props.style.width as number | string | undefined;

      if (typeof styleWidth === "number") {
        effectiveWidth = styleWidth;
      } else if (typeof styleWidth === "string") {
        const parsed = parseFloat(styleWidth);
        if (!Number.isNaN(parsed)) {
          effectiveWidth = parsed;
        }
      }
    }

    const zoom =
      typeof this.zoomScale?.get === "function" && this.zoomScale.get() !== 0
        ? this.zoomScale.get()
        : 1;

    // If the element has not yet been laid out, fall back to a neutral scale.
    if (!effectiveWidth || !widthFrame) {
      this.spriteScale = 1;
    } else {
      this.spriteScale = effectiveWidth / widthFrame / zoom;
    }

    this.spriteElContainer.style.transform = `scale(${this.spriteScale})`;

    const containerHeight =
      this.spriteElContainer.getBoundingClientRect().height;
    if (containerHeight) {
      this.spriteEl.style.height = `${containerHeight / zoom}px`;
    }

    if (callback && onResize) onResize(this.setInstance());
  };

  play = (withTimeout = false) => {
    const { onPlay, timeout } = this.props;

    if (!this.isPlaying) {
      setTimeout(
        () => {
          onPlay(this.setInstance());
          this.setIntervalPlayFunctions();
          this.isPlaying = true;
        },
        withTimeout ? timeout : 0,
      );
    }
  };

  setIntervalPlayFunctions = () => {
    if (this.intervalSprite) clearInterval(this.intervalSprite);
    this.intervalSprite = setInterval(() => {
      if (this.isPlaying) this.moveImage();
    }, 1000 / this.fps);
  };

  moveImage = (play = true) => {
    const { onEnterFrame, onEachFrame, loop, onLoopComplete } = this.props;

    const currentRow = Math.floor(this.frame / this.cols);
    const currentCol = this.frame - this.cols * currentRow;
    if (this.spriteElMove) {
      this.spriteElMove.style.backgroundPosition = `-${
        this.props.widthFrame * currentCol
      }px -${this.props.heightFrame * currentRow}px`;
    }

    if (onEnterFrame) {
      onEnterFrame.map((frameAction) => {
        if (frameAction.frame === this.frame && frameAction.callback) {
          frameAction.callback();
        }
      });
    }

    if (play) {
      if (this.direction === "rewind") {
        this.frame -= 1;
      } else {
        this.frame += 1;
      }

      if (onEachFrame) onEachFrame(this.setInstance());
    }

    if (this.isPlaying) {
      if (
        (this.direction === "forward" &&
          (this.frame === this.steps || this.frame === this.endAt)) ||
        (this.direction === "rewind" &&
          (this.frame === -1 || this.frame === this.endAt))
      ) {
        if (loop) {
          if (onLoopComplete) onLoopComplete(this.setInstance());
          this.completeLoopCycles += 1;
          this.frame = this.startAt
            ? this.startAt
            : this.direction === "rewind"
              ? this.steps - 1
              : 0;
        } else {
          this.pause();
        }
      }
    }
  };

  pause = () => {
    const { onPause } = this.props;

    this.isPlaying = false;
    clearInterval(this.intervalSprite);
    onPause(this.setInstance());
  };

  goToAndPlay = (frame) => {
    this.frame = frame ?? this.frame;
    this.play();
  };

  goToAndPause = (frame) => {
    this.pause();
    this.frame = frame ?? this.frame;
    this.moveImage();
  };

  setStartAt = (frame) => {
    this.startAt = frame ? frame - 1 : 0;
    return this.startAt;
  };

  setEndAt = (frame) => {
    this.endAt = frame;
    return this.endAt;
  };

  setFps = (fps) => {
    this.fps = fps;
    this.setIntervalPlayFunctions();
  };

  setDirection = (direction) => {
    this.direction = direction === "rewind" ? "rewind" : "forward";
    return this.direction;
  };

  getInfo = (param) => {
    switch (param) {
      case "direction":
        return this.direction;
      case "frame":
        return this.frame;
      case "fps":
        return this.fps;
      case "steps":
        return this.steps;
      case "width":
        if (!this.spriteElContainer) return 0;

        {
          const zoom =
            typeof this.zoomScale?.get === "function" &&
            this.zoomScale.get() !== 0
              ? this.zoomScale.get()
              : 1;

          return this.spriteElContainer.getBoundingClientRect().width / zoom;
        }
      case "height":
        if (!this.spriteElContainer) return 0;

        {
          const zoom =
            typeof this.zoomScale?.get === "function" &&
            this.zoomScale.get() !== 0
              ? this.zoomScale.get()
              : 1;

          return this.spriteElContainer.getBoundingClientRect().height / zoom;
        }
      case "scale":
        return this.spriteScale;
      case "zoomScale":
        return this.zoomScale;
      case "isPlaying":
        return this.isPlaying;
      case "isPaused":
        return !this.isPlaying;
      case "completeLoopCycles":
        return this.completeLoopCycles;
      default:
        throw new Error(
          `Invalid param \`${param}\` requested by Spritesheet.getinfo(). See the documentation on https://github.com/danilosetra/react-responsive-spritesheet`,
        );
    }
  };

  setInstance() {
    return {
      play: this.play,
      pause: this.pause,
      goToAndPlay: this.goToAndPlay,
      goToAndPause: this.goToAndPause,
      setStartAt: this.setStartAt,
      setEndAt: this.setEndAt,
      setFps: this.setFps,
      setDirection: this.setDirection,
      getInfo: this.getInfo,
    };
  }

  render() {
    return this.renderElements();
  }
}

Spritesheet.propTypes = {
  className: PropTypes.string,
  style: PropTypes.object,
  image: PropTypes.string.isRequired,
  widthFrame: PropTypes.number.isRequired,
  heightFrame: PropTypes.number.isRequired,
  steps: PropTypes.number.isRequired,
  fps: PropTypes.number.isRequired,
  direction: PropTypes.string,
  timeout: PropTypes.number,
  autoplay: PropTypes.bool,
  loop: PropTypes.bool,
  startAt: PropTypes.number,
  endAt: PropTypes.oneOfType([PropTypes.oneOf([false]), PropTypes.number]),
  background: PropTypes.string,
  backgroundSize: PropTypes.string,
  backgroundRepeat: PropTypes.string,
  backgroundPosition: PropTypes.string,
  getInstance: PropTypes.func,
  onClick: PropTypes.func,
  onDoubleClick: PropTypes.func,
  onMouseMove: PropTypes.func,
  onMouseEnter: PropTypes.func,
  onMouseLeave: PropTypes.func,
  onMouseOver: PropTypes.func,
  onMouseOut: PropTypes.func,
  onMouseDown: PropTypes.func,
  onMouseUp: PropTypes.func,
  onInit: PropTypes.func,
  onResize: PropTypes.oneOfType([PropTypes.oneOf([false]), PropTypes.func]),
  onPlay: PropTypes.func,
  onPause: PropTypes.func,
  onLoopComplete: PropTypes.oneOfType([
    PropTypes.oneOf([false]),
    PropTypes.func,
  ]),
  onEachFrame: PropTypes.oneOfType([PropTypes.oneOf([false]), PropTypes.func]),
  onEnterFrame: PropTypes.oneOfType([
    PropTypes.oneOf([false]),
    PropTypes.array,
  ]),
};

Spritesheet.defaultProps = {
  className: "",
  style: {},
  direction: "forward",
  timeout: 0,
  autoplay: true,
  loop: false,
  startAt: 0,
  endAt: false,
  background: "",
  backgroundSize: "cover",
  backgroundRepeat: "no-repeat",
  backgroundPosition: "",
  getInstance: () => {},
  onClick: () => {},
  onDoubleClick: () => {},
  onMouseMove: () => {},
  onMouseEnter: () => {},
  onMouseLeave: () => {},
  onMouseOver: () => {},
  onMouseOut: () => {},
  onMouseDown: () => {},
  onMouseUp: () => {},
  onInit: () => {},
  onResize: false,
  onPlay: () => {},
  onPause: () => {},
  onLoopComplete: false,
  onEachFrame: false,
  onEnterFrame: false,
};

export default Spritesheet;
