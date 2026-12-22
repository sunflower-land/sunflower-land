import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import classNames from "classnames";
import { Button } from "components/ui/Button";
import { Modal } from "components/ui/Modal";
import { Panel } from "components/ui/Panel";
import { RoundButton } from "components/ui/RoundButton";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useSound } from "lib/utils/hooks/useSound";
import cameraIcon from "assets/icons/camera.png";
import {
  captureWorldRect,
  type CaptureTarget,
  type Photo,
} from "./lib/capture";

/**
 * Photo of the whole farm (prototype, front end only): a small camera button
 * in design mode. One tap photographs the whole island (or the whole room)
 * without the HUD or any in-world UI, then shows the photo to download.
 */

/** Smaller than the HUD's 22-wide round buttons: it is a side feature. */
const BUTTON_SIZE = 18;
const ICON_WIDTH = 13;
const ICON_HEIGHT = 11;
/** How long the shutter flash takes to fade, in ms. */
const FLASH_MS = 400;

/**
 * The photo at a whole number of screen pixels per art pixel, the largest that
 * fits: any other size would draw some art pixels wider than others. A photo
 * too big for even one screen pixel per art pixel is shrunk to fit.
 */
const PhotoPreview: React.FC<{ photo: Photo; alt: string }> = ({
  photo,
  alt,
}) => {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [view, setView] = useState({ maxWidth: 0, maxHeight: 0, dpr: 1 });

  useEffect(() => {
    if (!box) return;
    const measure = () =>
      setView({
        maxWidth: box.clientWidth,
        maxHeight: window.innerHeight * 0.6,
        dpr: window.devicePixelRatio || 1,
      });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    // A height or zoom change can leave the box's own size as it was.
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [box]);

  const { maxWidth, maxHeight, dpr } = view;
  const perArtPixel = Math.floor(
    Math.min(
      (maxWidth * dpr) / photo.artWidth,
      (maxHeight * dpr) / photo.artHeight,
    ),
  );

  return (
    <div ref={setBox} className="flex justify-center w-full">
      {maxWidth > 0 && (
        <img
          src={photo.url}
          alt={alt}
          className={classNames({
            "max-w-full max-h-[60vh] object-contain": perArtPixel < 1,
          })}
          style={{
            imageRendering: "pixelated",
            ...(perArtPixel >= 1 && {
              width: (photo.artWidth * perArtPixel) / dpr,
              height: (photo.artHeight * perArtPixel) / dpr,
              maxWidth: "none",
            }),
          }}
        />
      )}
    </div>
  );
};

type Props = {
  getTarget: () => CaptureTarget | undefined;
};

export const PhotoMode: React.FC<Props> = ({ getTarget }) => {
  const { t } = useAppTranslation();
  const button = useSound("button");
  const [capturing, setCapturing] = useState(false);
  const [flash, setFlash] = useState(false);
  const [photo, setPhoto] = useState<Photo>();
  const [failed, setFailed] = useState(false);

  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Each photo's object URL lives as long as the photo is shown.
  useEffect(() => {
    if (!photo) return;
    return () => URL.revokeObjectURL(photo.url);
  }, [photo]);

  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(false), FLASH_MS);
    return () => clearTimeout(timer);
  }, [flash]);

  const takePhoto = async () => {
    if (capturing) return;
    button.play();
    const target = getTarget();
    const world = target?.wholeRect?.();
    setFailed(false);
    setFlash(true);
    setCapturing(true);
    try {
      if (!target || !world) throw new Error("nothing to photograph");
      const taken = await captureWorldRect(target, world);
      // Left landscaping meanwhile: nothing will show the photo or free it.
      if (mounted.current) setPhoto(taken);
      else URL.revokeObjectURL(taken.url);
    } catch {
      setFailed(true);
    } finally {
      setCapturing(false);
    }
  };

  const download = () => {
    if (!photo) return;
    const link = document.createElement("a");
    link.href = photo.url;
    link.download = `sunflower-land-${Date.now()}.png`;
    link.click();
  };

  const close = () => {
    setPhoto(undefined);
    setFailed(false);
  };

  return (
    <>
      <div className="absolute left-0 top-0 p-2.5">
        <RoundButton
          buttonSize={BUTTON_SIZE}
          disabled={capturing}
          onClick={takePhoto}
        >
          <img
            src={cameraIcon}
            alt={t("photoMode.open")}
            className="absolute group-active:translate-y-[2px]"
            style={{
              left: `${PIXEL_SCALE * ((BUTTON_SIZE - ICON_WIDTH) / 2)}px`,
              top: `${PIXEL_SCALE * ((BUTTON_SIZE - ICON_HEIGHT) / 2 - 1)}px`,
              width: `${PIXEL_SCALE * ICON_WIDTH}px`,
              imageRendering: "pixelated",
            }}
          />
        </RoundButton>
      </div>

      {/* The camera steps across the farm while the photo is taken: the
          screen stays covered meanwhile. */}
      {(capturing || flash) &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
            {capturing && (
              <Panel>
                <p className="text-sm px-2 py-1">{t("photoMode.developing")}</p>
              </Panel>
            )}
            <div
              className={classNames(
                "absolute inset-0 bg-white pointer-events-none transition-opacity",
                flash ? "opacity-80" : "opacity-0",
              )}
              style={{ transitionDuration: `${FLASH_MS}ms` }}
            />
          </div>,
          document.body,
        )}

      <Modal show={!capturing && (!!photo || failed)} onHide={close} size="lg">
        <CloseButtonPanel title={t("photoMode.title")} onClose={close}>
          {failed && <p className="text-sm p-2">{t("photoMode.failed")}</p>}
          {photo && (
            <div className="flex flex-col gap-2 p-1">
              <PhotoPreview photo={photo} alt={t("photoMode.title")} />
              <Button onClick={download}>{t("photoMode.download")}</Button>
            </div>
          )}
        </CloseButtonPanel>
      </Modal>
    </>
  );
};
