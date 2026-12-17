import { useContext, useEffect } from "react";
import { useSelector } from "@xstate/react";
import * as AuthProvider from "features/auth/lib/Provider";
import type { AuthMachineState } from "features/auth/lib/authMachine";
import type { Auction } from "features/game/lib/auctionMachine";
import { Context } from "features/game/GameProvider";
import { loadUpcomingAuction } from "features/retreat/components/auctioneer/actions/loadUpcomingAuction";
import { CONFIG } from "lib/config";

/**
 * The auction that is on, or starts within the hour, kept fresh for as long
 * as the player is online so the banner can play the moment it opens. Shared
 * by the farm and the world: walking between them doesn't ask again.
 */

/** The API lists an auction an hour ahead: this always sees it coming. */
const REFRESH_MS = 30 * 60 * 1000;
const CHECK_MS = 60 * 1000;
/** After a failure: soon enough for the next opening, gentle on a 429. */
const RETRY_MS = 5 * 60 * 1000;
/** Spreads players out when one auction's end sends them all for the next. */
const JITTER_MS = Math.random() * 2 * CHECK_MS;

let auction: Auction | undefined;
/** When the answer we hold was asked for: failures leave it alone. */
let loadedAt = 0;
let loading = false;
let retryAt = 0;

export const getUpcomingAuction = () => auction;

function isStale(now: number) {
  if (now - loadedAt >= REFRESH_MS) return true;
  const overAt = auction ? auction.endAt + JITTER_MS : Infinity;
  return loadedAt < overAt && now >= overAt;
}

async function refresh(token: string, transactionId: string) {
  const now = Date.now();
  if (!CONFIG.API_URL || !token) return;
  if (loading || now < retryAt || !isStale(now)) return;

  loading = true;
  try {
    auction = await loadUpcomingAuction({ token, transactionId });
    loadedAt = now;
  } catch {
    retryAt = Date.now() + RETRY_MS;
  } finally {
    loading = false;
  }
}

const _token = (state: AuthMachineState) => state.context.user.rawToken ?? "";

export function useUpcomingAuctionFeed() {
  const { authService } = useContext(AuthProvider.Context);
  const { gameService } = useContext(Context);
  const token = useSelector(authService, _token);

  useEffect(() => {
    const check = () =>
      void refresh(
        token,
        gameService.getSnapshot().context.transactionId as string,
      );
    check();
    const interval = setInterval(check, CHECK_MS);
    return () => clearInterval(interval);
  }, [token, gameService]);
}
