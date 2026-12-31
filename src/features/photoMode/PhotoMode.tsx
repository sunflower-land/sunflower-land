import React, { useContext, useEffect, useRef, useState } from "react";
import { useSelector } from "@xstate/react";
import { createPortal } from "react-dom";
import classNames from "classnames";
import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { Modal } from "components/ui/Modal";
import { Panel } from "components/ui/Panel";
import { RoundButton } from "components/ui/RoundButton";
import Switch from "components/ui/Switch";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useNow } from "lib/utils/hooks/useNow";
import { useSound } from "lib/utils/hooks/useSound";
import cameraIcon from "assets/icons/camera.png";
import {
  captureWorldRect,
  type Capture,
  type CaptureTarget,
  type Photo,
} from "./lib/capture";
import { framePhoto } from "./lib/frame";

/**
 * Photo of the whole farm (prototype, front end only): a small camera button
 * in design mode. One tap photographs the whole island (or the whole room)
 * without the HUD or any in-world UI, then shows the photo to download,
 * with, if the player likes, a banner naming the farm and the game's
 * address.
 */

/** Printed with the banner, so whoever is shown the photo knows what it is. */
const WEBSITE = "sunflower-land.com";
/** The banner switch is remembered between photos. */
const BANNER_KEY = "photoMode.banner";
const DAY_MS = 24 * 60 * 60 * 1000;
const YEAR_DAYS = 365;

const _username = (state: MachineState) => state.context.state.username;
const _createdAt = (state: MachineState) => state.context.state.createdAt;

const readBanner = () => {
  try {
    return localStorage.getItem(BANNER_KEY) === "true";
  } catch {
    return false;
  }
};

/** Smaller than the HUD's 22-wide round buttons: it is a side feature. */
const BUTTON_SIZE = 18;
const ICON_WIDTH = 13;
const ICON_HEIGHT = 11;
/** How long the shutter flash takes to fade, in ms. */
const FLASH_MS = 400;
/** From this many screen px per lettering px, uneven strokes don't show. */
const EVEN_ENOUGH = 3;

/**
 * The photo at a whole number of screen pixels per art pixel, the largest that
 * fits: any other size would draw some art pixels wider than others. A photo
 * too big for even one screen pixel per art pixel is shrunk to fit.
 *
 * Lettering finer than the art can still fall between screen pixels, and lose
 * whole rows of its strokes: the photo is smoothed then.
 */
export const PhotoPreview: React.FC<{
  photo: Photo;
  alt: string;
  /** The most of the window's height the photo may take. */
  maxHeight?: number;
}> = ({ photo, alt, maxHeight: heightShare = 0.6 }) => {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [view, setView] = useState({ maxWidth: 0, maxHeight: 0, dpr: 1 });

  useEffect(() => {
    if (!box) return;
    const measure = () =>
      setView({
        maxWidth: box.clientWidth,
        maxHeight: window.innerHeight * heightShare,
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
  }, [box, heightShare]);

  const { maxWidth, maxHeight, dpr } = view;
  const perArtPixel = Math.floor(
    Math.min(
      (maxWidth * dpr) / photo.artWidth,
      (maxHeight * dpr) / photo.artHeight,
    ),
  );

  const letteringPixel = perArtPixel * (photo.letteringPixel ?? 1);
  const smooth =
    photo.letteringPixel !== undefined &&
    (perArtPixel < 1 ||
      (letteringPixel < EVEN_ENOUGH && !Number.isInteger(letteringPixel)));

  return (
    <div ref={setBox} className="flex justify-center w-full">
      {maxWidth > 0 && (
        <img
          src={photo.url}
          alt={alt}
          className={classNames({
            "max-w-full object-contain": perArtPixel < 1,
          })}
          style={{
            imageRendering: smooth ? "auto" : "pixelated",
            ...(perArtPixel >= 1
              ? {
                  width: (photo.artWidth * perArtPixel) / dpr,
                  height: (photo.artHeight * perArtPixel) / dpr,
                  maxWidth: "none",
                }
              : { maxHeight: `${heightShare * 100}vh` }),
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
  const [capture, setCapture] = useState<Capture>();
  const [photo, setPhoto] = useState<Photo>();
  const [failed, setFailed] = useState(false);
  /** The switch was flipped but its photo couldn't be made [framing effect]. */
  const [bannerFailed, setBannerFailed] = useState(false);
  // Read from storage when a photo is taken [takePhoto], not while rendering.
  const [banner, setBanner] = useState(false);
  /** The banner setting the photo on show was framed with. */
  const [framedBanner, setFramedBanner] = useState<boolean>();
  /** The same, for the framing effect to read without re-running on it. */
  const lastFramed = useRef<boolean | undefined>(undefined);
  /** The stored setting is read once; after that the switch itself holds it. */
  const bannerRead = useRef(false);

  const { gameService } = useContext(Context);
  const username = useSelector(gameService, _username);
  const createdAt = useSelector(gameService, _createdAt);
  const now = useNow();
  const title = username
    ? t("photoMode.farmOf", { name: username })
    : t("photoMode.myFarm");
  // Counted in days for the first year, then in whole years.
  const day = Math.max(1, Math.floor((now - createdAt) / DAY_MS) + 1);
  const caption =
    day > YEAR_DAYS
      ? t("photoMode.year", { year: Math.floor((day - 1) / YEAR_DAYS) })
      : t("photoMode.day", { day });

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

  const saveBanner = (next: boolean) => {
    setBanner(next);
    try {
      localStorage.setItem(BANNER_KEY, String(next));
    } catch {
      // Not remembered past this visit, then.
    }
  };

  // The capture is framed again whenever the banner is switched.
  useEffect(() => {
    if (!capture) return;
    let stale = false;
    framePhoto(capture, {
      banner: banner ? { title, caption, footer: WEBSITE } : undefined,
    })
      .then((framed) => {
        if (stale) URL.revokeObjectURL(framed.url);
        else {
          setPhoto(framed);
          setFramedBanner(banner);
          lastFramed.current = banner;
        }
      })
      .catch(() => {
        if (stale) return;
        // The switch was flipped and its photo couldn't be made (the banner
        // art didn't load, say): back to the photo that is still on show.
        const shown = lastFramed.current;
        if (shown !== undefined && shown !== banner) {
          saveBanner(shown);
          setBannerFailed(true);
        } else setFailed(true);
      });
    return () => {
      stale = true;
    };
  }, [capture, banner, title, caption]);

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
    // Only the first time: storage that can't be written would otherwise
    // undo the player's choice on every new photo.
    if (!bannerRead.current) {
      bannerRead.current = true;
      setBanner(readBanner());
    }
    setFlash(true);
    setCapturing(true);
    try {
      if (!target || !world) throw new Error("nothing to photograph");
      const taken = await captureWorldRect(target, world);
      // Left landscaping meanwhile: nothing will show the photo.
      if (mounted.current) setCapture(taken);
    } catch {
      setFailed(true);
    } finally {
      setCapturing(false);
    }
  };

  // After a switch the old photo stays up until the new one is framed: it
  // isn't the one the switch describes, so it can't be downloaded meanwhile.
  const upToDate = framedBanner === banner;

  const download = () => {
    if (!photo || !upToDate) return;
    const link = document.createElement("a");
    link.href = photo.url;
    link.download = `sunflower-land-${Date.now()}.png`;
    link.click();
  };

  const toggleBanner = () => {
    setBannerFailed(false);
    saveBanner(!banner);
  };

  const close = () => {
    setCapture(undefined);
    setPhoto(undefined);
    setFramedBanner(undefined);
    lastFramed.current = undefined;
    setFailed(false);
    setBannerFailed(false);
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
              <Switch
                checked={banner}
                onChange={toggleBanner}
                label={t("photoMode.banner")}
              />
              {bannerFailed && (
                <Label type="danger">{t("photoMode.bannerFailed")}</Label>
              )}
              <Button disabled={!upToDate} onClick={download}>
                {t("photoMode.download")}
              </Button>
            </div>
          )}
        </CloseButtonPanel>
      </Modal>
    </>
  );
};
