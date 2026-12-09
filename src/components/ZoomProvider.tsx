import { SpringValue, useSpringValue, config } from "@react-spring/web";
import { usePinch } from "@use-gesture/react";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

const getScaleLimits = () => {
  const minScale = 0.5;
  const maxScale = 1;

  return { minScale, maxScale };
};

interface Context {
  scale: SpringValue<number>;
  /**
   * Turn the DOM pinch handler off until the returned function runs. For
   * surfaces that zoom themselves (the Phaser farm's camera): otherwise the
   * pinch also springs a `scale()` onto the hidden board on every frame.
   */
  suspendPinch: () => () => void;
}

export const ZoomContext = createContext<Context>({
  scale: new SpringValue(1),
  suspendPinch: () => () => undefined,
});

/** Suspend the DOM pinch zoom while the calling component is mounted. */
export const useSuspendDomPinch = () => {
  const { suspendPinch } = useContext(ZoomContext);
  useEffect(() => suspendPinch(), [suspendPinch]);
};

export const ZoomProvider: React.FC<React.PropsWithChildren> = ({
  children,
}) => {
  const scale = useSpringValue(1, { config: config.stiff });
  // ON HOLD: Looking to implement landscape mode for mobile. This is causing some serious bugs on iOS
  const { minScale, maxScale } = getScaleLimits();
  const [pinchSuspensions, setPinchSuspensions] = useState(0);

  const suspendPinch = useCallback(() => {
    setPinchSuspensions((count) => count + 1);
    return () => setPinchSuspensions((count) => count - 1);
  }, []);

  useEffect(() => {
    const onResize = () => scale.start(1);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [scale]);

  useEffect(() => {
    const handler = (e: Event) => e.preventDefault();
    document.addEventListener("gesturestart", handler);
    document.addEventListener("gesturechange", handler);
    document.addEventListener("gestureend", handler);
    return () => {
      document.removeEventListener("gesturestart", handler);
      document.removeEventListener("gesturechange", handler);
      document.removeEventListener("gestureend", handler);
    };
  }, []);

  usePinch(
    ({ offset: [delta] }) => {
      scale.start(delta);
    },
    {
      target: document.body,
      pointer: { touch: true },
      scaleBounds: { min: minScale, max: maxScale },
      enabled: pinchSuspensions === 0,
    },
  );

  const value = useMemo(() => ({ scale, suspendPinch }), [scale, suspendPinch]);

  return <ZoomContext.Provider value={value}>{children}</ZoomContext.Provider>;
};
