import { createPortal } from "react-dom";
import React, {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useSelector } from "@xstate/react";

import * as AuthProvider from "features/auth/lib/Provider";
import { Context } from "features/game/GameProvider";
import type { MinigameName } from "features/game/types/minigames";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { ClaimReward } from "features/game/expansion/components/ClaimReward";
import { getMinigamePrizeReward } from "features/game/events/minigames/claimMinigamePrize";

import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";

import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { CONFIG } from "lib/config";
import { ERRORS } from "lib/errors";
import { createErrorLogger, isNetworkError } from "lib/errorLogger";
import { getApiErrorDetail } from "lib/apiError";

import { portal } from "../community/actions/portal";
import { Loading } from "features/auth/components";
import type { InventoryItemName } from "features/game/types/game";
import { Box } from "components/ui/Box";
import { getKeys } from "lib/object";
import { ITEM_DETAILS } from "features/game/types/images";

import sflIcon from "assets/icons/flower_token.webp";
import { type IPortalDonation, PortalDonation } from "./PortalDonation";
import { getCachedFont } from "lib/utils/fonts";
import type { MachineState } from "features/game/lib/gameMachine";
import type { AuthMachineState } from "features/auth/lib/authMachine";
import { playActionSound } from "lib/utils/actionSounds";

const _gameMachineState = (state: MachineState) => state;
const _authMachineState = (state: AuthMachineState) => state;

const PORTAL_LOAD_TIMEOUT_MS = 30_000;

type PortalPurchase = {
  sfl: number;
  items?: Partial<Record<InventoryItemName, number>>;
};

/**
 * For minigames where the key is different to the hosted domain name
 */
const DOMAIN_MAP: Partial<Record<MinigameName, string>> = {
  "festival-of-colors-2025": "festival-of-colors",
  "christmas-2026": "halloween",
  "chaacs-temple": "chaacs-temple.minigames",
  /** Host: `https://chicken-rescue-v2.minigames.sunflower-land.com` */
  "chicken-rescue-v2": "chicken-rescue-v2.minigames",
};

/**
 * Iframe base URL resolution:
 * 1. `iframeBaseUrl` when set (e.g. player economy dashboard → `*.economies.sunflower-land.com`).
 * 2. `VITE_PORTAL_GAME_URL` when set (local / override).
 * 3. `apiPlayUrl` from the minigame session API when provided.
 * 4. `DOMAIN_MAP` / default `https://{portalName}.sunflower-land.com`.
 */
function resolveMinigameIframeBaseUrl(
  portalName: MinigameName,
  apiPlayUrl?: string,
  iframeBaseUrl?: string,
): string {
  const locked = iframeBaseUrl?.trim();
  if (locked) {
    return locked.replace(/\/$/, "");
  }

  const fromEnv = CONFIG.PORTAL_GAME_URL?.trim();
  if (fromEnv) {
    return fromEnv.replace(/\/$/, "");
  }

  const fromApi = apiPlayUrl?.trim();
  if (fromApi) {
    return fromApi.replace(/\/$/, "");
  }

  const slug = DOMAIN_MAP[portalName] ?? portalName;
  return `https://${slug}.sunflower-land.com`;
}

interface Props {
  portalName: MinigameName;
  onClose: () => void;
  /** Canonical play URL from `GET /portal/:id/minigame` when API provides `playUrl`. */
  playUrl?: string;
  /**
   * When set, used as the iframe origin and wins over `VITE_PORTAL_GAME_URL` and `playUrl`.
   * Player economy dashboard uses `https://{slug}.economies.sunflower-land.com`.
   */
  iframeBaseUrl?: string;
}

export const Portal: React.FC<Props> = ({
  portalName,
  onClose,
  playUrl,
  iframeBaseUrl,
}) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const { gameService } = useContext(Context);
  const gameState = useSelector(gameService, _gameMachineState);

  const { authService } = useContext(AuthProvider.Context);
  const authState = useSelector(authService, _authMachineState);
  const [url, setUrl] = useState<string>();

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [isComplete, setIsComplete] = useState(false);
  const [purchase, setPurchase] = useState<PortalPurchase | undefined>(
    undefined,
  );
  const [donation, setDonation] = useState<IPortalDonation | undefined>();

  const { t } = useAppTranslation();

  /**
   * Parent auth/farm context updates often (token refresh, SAVE, etc.). Those must not
   * re-run iframe URL construction or the `src` change reloads the embedded minigame.
   * The minigame persists JWT in sessionStorage after first load (`chicken-rescue-v2` url.ts).
   */
  const rawTokenRef = useRef(authState.context.user.rawToken);
  const farmIdRef = useRef(gameState.context.farmId);

  const rawToken = authState.context.user.rawToken;
  const farmId = gameState.context.farmId;

  useEffect(() => {
    playActionSound("portal");
  }, []);

  useEffect(() => {
    rawTokenRef.current = rawToken;
    farmIdRef.current = farmId;
  }, [rawToken, farmId]);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setLoadFailed(false);
      setUrl(undefined);

      try {
        let token = "";
        if (CONFIG.API_URL) {
          const { token: portalToken } = await portal({
            portalId: portalName,
            token: rawTokenRef.current as string,
            farmId: farmIdRef.current,
          });
          token = portalToken;
        }

        const baseUrl = resolveMinigameIframeBaseUrl(
          portalName,
          playUrl,
          iframeBaseUrl,
        );

        const language = localStorage.getItem("language") || "en";
        const font = getCachedFont();

        const params = new URLSearchParams();
        params.set("jwt", token);
        params.set("network", CONFIG.NETWORK);
        params.set("language", language);
        params.set("font", font);
        if (CONFIG.API_URL) {
          params.set("apiUrl", CONFIG.API_URL);
        }

        const nextUrl = `${baseUrl}?${params.toString()}`;

        if (!cancelled) {
          setUrl(nextUrl);
        }
      } catch (error) {
        if (!cancelled) {
          setLoading(false);
          setLoadFailed(true);
          // A dropped connection is not reported. Expected API outcomes (an
          // expired session, maintenance, rate limiting) carry their own
          // codes, which the logger already filters. The portal and attempt
          // are part of the message so retries are not deduplicated.
          if (!isNetworkError(error)) {
            const detail = getApiErrorDetail(error);
            const cause =
              error instanceof Error ? error.message : String(error);
            createErrorLogger(
              "react_portal",
              farmIdRef.current,
            )({
              code: detail?.code,
              message: `Minigame ${portalName} failed to open (attempt ${loadAttempt + 1}): ${cause}`,
              status: detail?.status,
              endpoint: detail?.endpoint,
              transactionId: detail?.transactionId,
              stack: error instanceof Error ? error.stack : undefined,
              meta: {
                ...detail?.meta,
                portal: portalName,
                attempt: loadAttempt,
              },
            });
          }
        }
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [portalName, playUrl, iframeBaseUrl, loadAttempt]);

  const handleMessage = useCallback(
    (event: MessageEvent) => {
      const iframeWindow = iframeRef.current?.contentWindow;
      const iframeOrigin = url
        ? new URL(url, window.location.origin).origin
        : undefined;

      if (
        !iframeWindow ||
        !iframeOrigin ||
        event.source !== iframeWindow ||
        event.origin !== iframeOrigin
      ) {
        return;
      }

      const eventName = event.data?.event;

      if (eventName === "closePortal") {
        setLoading(false);
        setUrl("");
        onClose();
      }

      if (eventName === "claimPrize") {
        setLoading(false);
        setIsComplete(true);
        return;
      }

      if (eventName === "purchase") {
        setPurchase(event.data);
        return;
      }

      if (eventName === "donated") {
        setDonation(event.data);
        return;
      }

      if (eventName === "attemptStarted") {
        gameService.send({ type: "minigame.attemptStarted", id: portalName });
        gameService.send({ type: "SAVE" });
        return;
      }

      if (eventName === "scoreSubmitted") {
        gameService.send({
          type: "minigame.scoreSubmitted",
          score: event.data.score,
          id: portalName,
          // Only portals with a free-play mode send it
          ...(typeof event.data.ranked === "boolean" && {
            ranked: event.data.ranked,
          }),
        });
        gameService.send({ type: "SAVE" });
      }
    },
    [gameService, onClose, portalName, url],
  );

  useEffect(() => {
    window.addEventListener("message", handleMessage);

    return () => {
      window.removeEventListener("message", handleMessage);
    };
  }, [handleMessage]);

  useEffect(() => {
    if (!url || !loading) return;

    const timeout = window.setTimeout(() => {
      setLoading(false);
      setLoadFailed(true);
      createErrorLogger(
        "react_portal",
        farmIdRef.current,
      )({
        code: ERRORS.PORTAL_LOAD_ERROR,
        message: `Minigame ${portalName} did not load within ${PORTAL_LOAD_TIMEOUT_MS}ms (attempt ${loadAttempt + 1})`,
        meta: { portal: portalName, attempt: loadAttempt },
      });
    }, PORTAL_LOAD_TIMEOUT_MS);

    return () => window.clearTimeout(timeout);
  }, [loading, url, portalName, loadAttempt]);

  const confirmPurchase = () => {
    gameService.send({
      type: "minigame.itemPurchased",
      id: portalName,
      sfl: purchase?.sfl,
      items: purchase?.items,
    });
    gameService.send({ type: "SAVE" });
    playActionSound("buy");

    if (iframeRef.current) {
      iframeRef.current.contentWindow?.postMessage(
        {
          event: "purchased",
          sfl: purchase?.sfl,
          items: purchase?.items,
        },
        "*",
      );
    }

    setPurchase(undefined);
  };

  const onClaim = () => {
    gameService.send({ type: "minigame.prizeClaimed", id: portalName });

    onClose();
  };

  if (isComplete) {
    const { prizes, games } = gameState.context.state.minigames;
    const prize = prizes[portalName];
    // A tiered prize pays the tier this run reached
    const history =
      prize &&
      games[portalName]?.history[
        new Date(prize.startAt).toISOString().slice(0, 10)
      ];
    const reward =
      (prize && history && getMinigamePrizeReward({ prize, history })) ?? prize;

    return (
      <ClaimReward
        onClaim={onClaim}
        reward={{
          message: "Congratulations, you completed the mission!",
          factionPoints: 0,
          id: "discord-bonus",
          items: reward?.items ?? {},
          wearables: reward?.wearables ?? {},
          sfl: 0,
          coins: reward?.coins ?? 0,
        }}
      />
    );
  }

  if (loadFailed) {
    return (
      <div className="flex min-h-[48px] items-center gap-2 p-1 pr-12">
        <Label type="danger">{t("error")}</Label>
        <Button onClick={() => setLoadAttempt((attempt) => attempt + 1)}>
          {t("retry")}
        </Button>
      </div>
    );
  }

  return (
    <>
      {loading && (
        <div className="flex min-h-[48px] items-center pr-12">
          <Loading />
        </div>
      )}
      {url &&
        createPortal(
          <div
            data-html2canvas-ignore="true"
            aria-label="Hud"
            className={`fixed inset-0 z-50 ${loading ? "invisible" : ""}`}
          >
            <iframe
              src={url}
              className="w-full h-full absolute z-10"
              ref={iframeRef} // Set ref to the iframe
              title={portalName}
              onLoad={() => setLoading(false)}
            />
          </div>,
          document.body,
        )}
      {purchase &&
        createPortal(
          <div
            data-html2canvas-ignore="true"
            aria-label="Hud"
            className="fixed inset-safe-area z-[60] flex items-center justify-center"
            style={{
              background: "rgb(0 0 0 / 56%)",
            }}
          >
            <CloseButtonPanel
              className="w-[500px]"
              onClose={() => setPurchase(undefined)}
            >
              <div className="p-1">
                <Label type="default" className="mb-2">
                  {t("minigame.purchase")}
                </Label>
                <p className="text-sm">{`${t("minigame.confirm")}`}</p>
                {!!purchase.sfl && (
                  <div className="flex mb-1 items-center">
                    <Box image={sflIcon} />
                    <span className="ml-1">{`${purchase.sfl} x FLOWER`}</span>
                  </div>
                )}
                {getKeys(purchase.items ?? {}).map((key) => {
                  const item = purchase.items?.[key] ?? 0;
                  return (
                    <div className="flex mb-1 items-center" key={key}>
                      <Box image={ITEM_DETAILS[key].image} />
                      <span className="ml-1">{`${item} x ${key}`}</span>
                    </div>
                  );
                })}
              </div>
              <Button onClick={confirmPurchase}> {t("confirm")}</Button>
            </CloseButtonPanel>
          </div>,
          document.body,
        )}

      {!!donation &&
        createPortal(
          <div
            data-html2canvas-ignore="true"
            aria-label="Hud"
            className="fixed inset-safe-area z-[60] flex items-center justify-center"
            style={{
              background: "rgb(0 0 0 / 56%)",
            }}
          >
            <CloseButtonPanel
              className="w-[500px]"
              onClose={() => setDonation(undefined)}
            >
              <PortalDonation
                donation={donation}
                portalName={portalName}
                onClose={() => setDonation(undefined)}
              />
            </CloseButtonPanel>
          </div>,
          document.body,
        )}
    </>
  );
};
