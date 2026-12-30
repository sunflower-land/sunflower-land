import React, { useEffect } from "react";

import { Beta } from "./components/Beta";
import { SomethingWentWrong } from "./components/SomethingWentWrong";
import { DuplicateUser } from "./components/DuplicateUser";
import { Congestion } from "./components/Congestion";
import { SessionExpired } from "./components/SessionExpired";
import { type ErrorCode, ERRORS, isSocialLinkError } from "lib/errors";
import { TooManyRequests } from "./components/TooManyRequests";
import { Maintenance } from "./components/Maintenance";
import { MultipleDevices } from "./components/MultipleDevices";
import { Blocked } from "./components/Blocked";
import { ClockIssue } from "features/game/components/ClockIssue";
import { SFLExceeded } from "features/game/components/SFLExceeded";
import { NotOnDiscordServer } from "./components/NotOnDiscordServer";
import { TooManyFarms } from "./components/TooManyFarms";
import { TradeNotFound } from "./components/TradeNotFound";
import { NoLegendaryEggsLeft } from "./components/NoLegendaryEggsLeft";
import { CONFIG } from "lib/config";
import { MarketplaceTransferInProgress } from "./components/MarketplaceTransferInProgress";
import { MarketplaceListingNotClaimed } from "./components/MarketplaceListingNotClaimed";
import { ClientOutdated } from "./components/ClientOutdated";
import { DuplicateWithdraw } from "./components/DuplicateWithdraw";
import { SocialIdentityHasFarm } from "./components/SocialIdentityHasFarm";
import { LinkedWalletHasFarm } from "./components/LinkedWalletHasFarm";
import { GoogleLoginDisabled } from "./components/GoogleLoginDisabled";
import { GoogleEmailHasPassword } from "./components/GoogleEmailHasPassword";
import { TwitterShowcaseError } from "./components/TwitterShowcaseError";
import { MarketplaceWithdrawCooldown } from "./components/MarketplaceWithdrawCooldown";
import { SocialLinkError } from "./components/SocialLinkError";

interface Props {
  errorCode: ErrorCode;
}
export const ErrorMessage: React.FC<Props> = ({ errorCode }) => {
  useEffect(() => {
    const body = document.querySelector("body");

    if (body) {
      body.style.pointerEvents = "none";
    }

    return () => {
      if (body) {
        body.style.pointerEvents = "initial";
      }
    };
  }, []);

  if (errorCode === ERRORS.WITHDRAW_DUPLICATE) {
    return <DuplicateWithdraw />;
  }

  if (errorCode === ERRORS.WITHDRAW_MARKETPLACE_COOLDOWN) {
    return <MarketplaceWithdrawCooldown />;
  }

  if (errorCode === ERRORS.NO_FARM) {
    return <Beta />;
  }

  if (errorCode === ERRORS.BLOCKED) {
    return <Blocked />;
  }

  if (errorCode === ERRORS.DISCORD_USER_EXISTS) {
    return <DuplicateUser />;
  }

  if (errorCode === ERRORS.SOCIAL_IDENTITY_HAS_FARM) {
    return <SocialIdentityHasFarm />;
  }

  if (errorCode === ERRORS.LINKED_WALLET_HAS_FARM) {
    return <LinkedWalletHasFarm />;
  }

  if (errorCode === ERRORS.GOOGLE_LOGIN_DISABLED) {
    return <GoogleLoginDisabled />;
  }

  if (errorCode === ERRORS.GOOGLE_EMAIL_HAS_PASSWORD) {
    return <GoogleEmailHasPassword />;
  }

  if (
    errorCode === ERRORS.TWITTER_NOT_CONNECTED ||
    errorCode === ERRORS.TWITTER_ALREADY_SHOWCASED ||
    errorCode === ERRORS.TWITTER_INVALID_URL ||
    errorCode === ERRORS.TWITTER_POST_RELINK_REQUIRED
  ) {
    return <TwitterShowcaseError errorCode={errorCode} />;
  }

  if (errorCode === ERRORS.DISCORD_NOT_ON_SERVER) {
    return <NotOnDiscordServer />;
  }

  if (isSocialLinkError(errorCode)) {
    return <SocialLinkError errorCode={errorCode} />;
  }

  if (errorCode === ERRORS.NETWORK_CONGESTED) {
    return <Congestion />;
  }

  if (errorCode === ERRORS.SESSION_EXPIRED) {
    return <SessionExpired />;
  }

  if (
    errorCode === ERRORS.TOO_MANY_REQUESTS ||
    errorCode === ERRORS.EFFECT_TOO_MANY_REQUESTS
  ) {
    return <TooManyRequests />;
  }

  if (errorCode === ERRORS.MAINTENANCE) {
    return <Maintenance />;
  }

  if (errorCode === ERRORS.MULTIPLE_DEVICES_OPEN) {
    return <MultipleDevices />;
  }

  // The event API only answers 400 with EF-002 when the request's
  // `createdAt` falls outside its clock window, so it is the same device
  // clock problem autosave reports as AS-002.
  if (
    errorCode === ERRORS.AUTOSAVE_CLOCK_ERROR ||
    errorCode === ERRORS.EFFECT_BAD_REQUEST
  ) {
    return <ClockIssue />;
  }

  if (errorCode === ERRORS.SYNC_DAILY_SFL_MINT_EXCEEDED) {
    return <SFLExceeded />;
  }

  if (
    CONFIG.NETWORK === "mainnet" &&
    (errorCode === ERRORS.SIGN_UP_TOO_MANY_FARMS ||
      errorCode === ERRORS.CLAIM_FARM_TOO_MANY_FARMS)
  ) {
    return <TooManyFarms />;
  }
  if (errorCode === ERRORS.TRADE_NOT_FOUND) {
    return <TradeNotFound />;
  }

  if (errorCode === ERRORS.NO_LEGENDARY_EGGS_LEFT) {
    return <NoLegendaryEggsLeft />;
  }

  if (
    errorCode === ERRORS.BUY_GEMS_MARKETPLACE_TRANSFER_IN_PROGRESS ||
    errorCode === ERRORS.RESET_MARKETPLACE_TRANSFER_IN_PROGRESS
  ) {
    return <MarketplaceTransferInProgress />;
  }

  if (
    errorCode === ERRORS.BUY_GEMS_MARKETPLACE_UNCLAIMED_LISTINGS ||
    errorCode === ERRORS.RESET_MARKETPLACE_UNCLAIMED_LISTINGS
  ) {
    return <MarketplaceListingNotClaimed />;
  }

  if (
    errorCode === ERRORS.AUTOSAVE_CLIENT_ERROR ||
    errorCode === ERRORS.SESSION_CLIENT_ERROR
  ) {
    return <ClientOutdated />;
  }

  return <SomethingWentWrong />;
};
