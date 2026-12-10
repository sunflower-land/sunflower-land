import React, { useContext, useEffect } from "react";
import { Modal } from "components/ui/Modal";
import { useSelector } from "@xstate/react";

import { useInterval } from "lib/utils/hooks/useInterval";
import * as AuthProvider from "features/auth/lib/Provider";

import { Loading } from "features/auth/components";
import type { ErrorCode } from "lib/errors";
import { ErrorMessage } from "features/auth/ErrorMessage";
import { Refreshing } from "features/auth/components/Refreshing";
import { AddingSFL } from "features/auth/components/AddingSFL";
import { Context } from "../GameProvider";
import {
  type BlockchainState,
  INITIAL_SESSION,
  type MachineState,
  type StateValues,
} from "../lib/gameMachine";
import { ToastProvider } from "../toast/ToastProvider";
import { ToastPanel } from "../toast/ToastPanel";
import { Panel } from "components/ui/Panel";

import { Swarming } from "../components/Swarming";
import { SessionWatcher } from "../components/SessionWatcher";
import { Captcha } from "../components/captcha/Captcha";
import { Cooldown } from "../components/Cooldown";
import { Route, Routes } from "react-router";
import { Land } from "./Land";
import { FarmPhaser, preloadFarmPhaser } from "features/farmEngine/lazyFarm";
import { isPhaserFarm } from "lib/farmRenderer";
import { VisitingHud } from "features/island/hud/VisitingHud";
import { VisitLandExpansionForm } from "./components/VisitLandExpansionForm";

import { IslandNotFound } from "./components/IslandNotFound";
import { Introduction } from "./components/Introduction";
import { Welcome } from "./components/Welcome";
import { Purchasing } from "../components/Purchasing";
import { ClaimAuction } from "../components/auctionResults/ClaimAuction";
import { RefundAuction } from "../components/auctionResults/RefundAuction";
import { Promo } from "./components/Promo";
import { Traded } from "../components/Traded";
import { Sniped } from "../components/Sniped";
import { YearInReviewPrompt } from "features/yearInReview/components/YearInReviewPrompt";
import { YearInReview } from "features/yearInReview/YearInReviewPage";
import { NewMail } from "./components/NewMail";
import { Blacklisted } from "../components/Blacklisted";
import { AirdropPopup } from "./components/Airdrop";
import { MarketplaceSalesPopup } from "./components/MarketplaceSalesPopup";
import { isBuildingReady, PIXEL_SCALE, TEST_FARM } from "../lib/constants";
import classNames from "classnames";
import { Label } from "components/ui/Label";
import { CONFIG } from "lib/config";
import { Home } from "features/home/Home";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { Listed } from "../components/Listed";
import { ListingDeleted } from "../components/listingDeleted";
import type { AuthMachineState } from "features/auth/lib/authMachine";
import { usePWAInstall } from "features/pwa/PWAInstallProvider";
import { fixInstallPromptTextStyles } from "features/pwa/lib/fixInstallPromptStyles";
import { hasFeatureAccess } from "lib/flags";
import { SUNNYSIDE } from "assets/sunnyside";
import { PriceChange } from "../components/PriceChange";
import { VIPOffer } from "../components/modal/components/VIPItems";
import { StarterOfferModal } from "../components/modal/components/StarterOfferModal";
import { RoninWaypointLoginModal } from "features/roninMigration/RoninWaypointLoginModal";
import { GreenhouseInside } from "features/greenhouse/GreenhouseInside";
import { SomethingArrived } from "./components/SomethingArrived";
import { TradeAlreadyFulfilled } from "../components/TradeAlreadyFulfilled";
import { NPC_WEARABLES } from "lib/npcs";
import { Transaction } from "features/island/hud/Transaction";
import { Gems } from "./components/Gems";
import { HenHouseInside } from "features/henHouse/HenHouseInside";
import { BarnInside } from "features/barn/BarnInside";
import { PigpenInside } from "features/pigpen/PigpenInside";
import { PetHouseInside } from "features/petHouse/PetHouseInside";
import {
  STATE_MACHINE_EFFECTS,
  STATE_MACHINE_VISIT_EFFECTS,
} from "../actions/effect";
import type { TranslationKeys } from "lib/i18n/dictionaries/types";
import type { PlacedItem } from "../types/game";
import { Ocean } from "features/world/ui/Ocean";
import { OffersAcceptedPopup } from "./components/OffersAcceptedPopup";
import { Marketplace } from "features/marketplace/Marketplace";
import { CompetitionModal } from "features/competition/CompetitionBoard";
import { SeasonChanged } from "./components/temperateSeason/SeasonChanged";
import { CalendarEvent } from "./components/temperateSeason/CalendarEvent";
import { WeatherEventPopup } from "./components/temperateSeason/WeatherEventPopup";
import { DailyReset } from "../components/DailyReset";
import { DailyResetModal } from "../components/DailyResetModal";
import { RoninJinClaim } from "./components/RoninJinClaim";
import {
  EFFECT_SUCCESS_COMPONENTS,
  EffectSuccess,
} from "./components/effects/EffectSuccess";
import { LoveCharm } from "./components/LoveCharm";
import { ClaimReferralRewards } from "./components/ClaimReferralRewards";
import { ReferralsAnnouncement } from "./components/ReferralsAnnouncement";
import { TermsAndConditions } from "./components/TermsAndConditions";
import { RewardBox } from "features/rewardBoxes/RewardBox";
import { SystemMessageWidget } from "features/announcements/SystemMessageWidget";
import { TradesCleared } from "./components/TradesCleared";
import { RevealPet } from "features/island/pets/RevealPet";
import { OnChainRaffleRewardModal } from "./components/OnChainRaffleRewardModal";
import { MigrateToLinkedWallet } from "./components/MigrateToLinkedWallet";
import { DailyRewardClaim } from "../components/DailyReward";

function camelToDotCase(str: string): string {
  return str.replace(/([a-z])([A-Z])/g, "$1.$2").toLowerCase() as string;
}

const land = SUNNYSIDE.land.island;

const getModalStatesForEffects = () =>
  Object.values({
    ...STATE_MACHINE_EFFECTS,
  }).reduce(
    (states, stateName) => ({
      ...states,
      [stateName]: true,
      [`${stateName}Failed`]: true,
      [`${stateName}Success`]: true,
    }),
    {} as Record<BlockchainState["value"], boolean>,
  );

const getModalStatesForVisitingEffects = () =>
  Object.values({
    ...STATE_MACHINE_VISIT_EFFECTS,
  }).reduce(
    (states, stateName) => ({
      ...states,
      [stateName]: true,
      [`${stateName}Failed`]: true,
      [`${stateName}Success`]: true,
    }),
    {} as Record<BlockchainState["value"], boolean>,
  );

const checkForActiveEffectState = (
  state: MachineState,
  type?: "Success" | "Failed",
) => {
  const visitEffectActive = Object.values(STATE_MACHINE_VISIT_EFFECTS).some(
    (stateName) => state.matches(`${stateName}${type ?? ""}`),
  );
  const effectEffectActive = Object.values(STATE_MACHINE_EFFECTS).some(
    (stateName) => state.matches(`${stateName}${type ?? ""}`),
  );

  return visitEffectActive || effectEffectActive;
};

export const AUTO_SAVE_INTERVAL = 1000 * 60; // autosave every 60 seconds
const SHOW_MODAL: Record<StateValues, boolean> = {
  ...getModalStatesForEffects(),
  ...getModalStatesForVisitingEffects(),
  // Hide these modals
  depositingFlower: false,
  depositingFlowerSuccess: false,
  depositingFlowerFailed: false,
  depositingSFL: false,
  depositingSFLSuccess: false,
  depositingSFLFailed: false,
  changingUsername: false,
  changingUsernameSuccess: false,
  changingUsernameFailed: false,
  assigningUsername: false,
  assigningUsernameSuccess: false,
  assigningUsernameFailed: false,
  claimingStreamReward: false,
  claimingStreamRewardSuccess: false,
  claimingStreamRewardFailed: false,
  exchangingEconomy: false,
  exchangingEconomySuccess: false,
  exchangingEconomyFailed: false,
  airdroppingRewardFailed: false,
  completingProject: false,
  completingProjectSuccess: false,
  unlockingFarmhand: false,
  unlockingFarmhandSuccess: false,
  resettingPetRequests: false,
  resettingPetRequestsSuccess: false,
  linkingSocial: false,
  linkingSocialSuccess: false,
  linkingSocialFailed: false,
  togglingSocialLogin: false,
  togglingSocialLoginSuccess: false,
  togglingSocialLoginFailed: false,
  linkingWallet: false,
  linkingWalletSuccess: false,
  linkingWalletFailed: false,
  // Unlinking a social account is handled inline in the settings panel.
  unlinkingSocial: false,
  unlinkingSocialSuccess: false,
  unlinkingSocialFailed: false,
  // Showcasing / removing a tweet is handled inline in the mailbox Community tab.
  showcasingTwitter: false,
  showcasingTwitterSuccess: false,
  showcasingTwitterFailed: false,
  removingShowcase: false,
  removingShowcaseSuccess: false,
  removingShowcaseFailed: false,
  // Boosting an X post is handled inline in the mailbox Community tab.
  boostingTwitter: false,
  boostingTwitterSuccess: false,
  boostingTwitterFailed: false,

  // Every new state should be added below here
  gems: true,
  communityCoin: true,
  referralRewards: true,
  referrals: false,
  loading: true,
  playing: false,
  autosaving: false,
  error: true,
  buyingBlockBucks: true,
  refreshing: true,
  landscaping: false,
  swarming: true,
  coolingDown: true,
  randomising: false,
  visiting: false,
  loadLandToVisit: true,
  landToVisitNotFound: true,
  revealing: false,
  revealed: false,
  genieRevealed: false,
  beanRevealed: false,
  buyingSFL: true,
  depositing: true,
  introduction: false,
  welcome: true,
  termsAndConditions: true,
  vip: true,
  transacting: true,
  auctionResults: false,
  claimAuction: false,
  refundAuction: false,
  onChainRaffleAcknowledgment: false,
  promo: true,
  priceChanged: true,
  buds: false,
  mailbox: false,
  blacklisted: true,
  airdrop: true,
  offers: true,
  marketplaceSale: true,
  tradesCleared: true,
  portalling: true,
  sellMarketResource: false,
  somethingArrived: true,
  seasonChanged: false,
  dailyReset: false,
  dailyResetting: false,
  jinAirdrop: true,
  linkWallet: true,
  dailyReward: true,
  starterOffer: true,
  captcha: true,
};

// State change selectors
const isWelcome = (state: MachineState) => state.matches("welcome");
const isTermsAndConditions = (state: MachineState) =>
  state.matches("termsAndConditions");
const isLoading = (state: MachineState) =>
  state.matches("loading") || state.matches("portalling");
const isPortalling = (state: MachineState) => state.matches("portalling");
const isTrading = (state: MachineState) => state.matches("trading");
const isTraded = (state: MachineState) => state.matches("traded");
const isListing = (state: MachineState) => state.matches("listing");
const isListed = (state: MachineState) => state.matches("listed");
const isDeletingListing = (state: MachineState) =>
  state.matches("deleteTradeListing");
const isListingDeleted = (state: MachineState) =>
  state.matches("tradeListingDeleted");
const isSniped = (state: MachineState) => state.matches("sniped");
const isTradeAlreadyFulfilled = (state: MachineState) =>
  state.matches("tradeAlreadyFulfilled");
const hasMarketPriceChanged = (state: MachineState) =>
  state.matches("priceChanged");
const isRefreshing = (state: MachineState) => state.matches("refreshing");
const isBuyingSFL = (state: MachineState) => state.matches("buyingSFL");
const isError = (state: MachineState) => state.matches("error");
const isSwarming = (state: MachineState) => state.matches("swarming");
const isCaptcha = (state: MachineState) => state.matches("captcha");
const isPurchasing = (state: MachineState) =>
  state.matches("purchasing") || state.matches("buyingBlockBucks");

const showGems = (state: MachineState) => state.matches("gems");
const showCommunityCoin = (state: MachineState) =>
  state.matches("communityCoin");
const _showReferralRewards = (state: MachineState) =>
  state.matches("referralRewards");
const isReferralsAnnouncement = (state: MachineState) =>
  state.matches("referrals");
const isCoolingDown = (state: MachineState) => state.matches("coolingDown");
const isDepositing = (state: MachineState) => state.matches("depositing");
const isLoadingLandToVisit = (state: MachineState) =>
  state.matches("loadLandToVisit");
const isLoadingSession = (state: MachineState) =>
  state.matches("loading") && state.context.sessionId === INITIAL_SESSION;
const isLandToVisitNotFound = (state: MachineState) =>
  state.matches("landToVisitNotFound");
const currentState = (state: MachineState) => state.value;
const getErrorCode = (state: MachineState) => state.context.errorCode;
const getActions = (state: MachineState) => state.context.actions;
const getDraftActions = (state: MachineState) => state.context.draftActions;

const isTransacting = (state: MachineState) => state.matches("transacting");
const isClaimAuction = (state: MachineState) => state.matches("claimAuction");
const isRefundingAuction = (state: MachineState) =>
  state.matches("refundAuction");
const isPromoing = (state: MachineState) => state.matches("promo");
const isBlacklisted = (state: MachineState) => state.matches("blacklisted");
const getBanReason = (state: MachineState) => state.context.banReason;
const getBanMessage = (state: MachineState) => state.context.banMessage;
const hasAirdrop = (state: MachineState) => state.matches("airdrop");
const isOnChainRaffleAcknowledgment = (state: MachineState) =>
  state.matches("onChainRaffleAcknowledgment");
const hasFulfilledOffers = (state: MachineState) => state.matches("offers");
const hasVipNotification = (state: MachineState) => state.matches("vip");
const isPlaying = (state: MachineState) => state.matches("playing");
const isDailyReward = (state: MachineState) => state.matches("dailyReward");
const somethingArrived = (state: MachineState) =>
  state.matches("somethingArrived");

const isEffectPending = (state: MachineState) =>
  checkForActiveEffectState(state);

const isEffectSuccess = (state: MachineState) =>
  checkForActiveEffectState(state, "Success");

const isEffectFailed = (state: MachineState) =>
  checkForActiveEffectState(state, "Failed");

const hasMarketplaceSales = (state: MachineState) =>
  state.matches("marketplaceSale");
const isTradesCleared = (state: MachineState) => state.matches("tradesCleared");
const isCompetition = (state: MachineState) => state.matches("competition");
const isSeasonChanged = (state: MachineState) => state.matches("seasonChanged");
const isCalendarEvent = (state: MachineState) => state.matches("calendarEvent");
const isWeatherEvent = (state: MachineState) => state.matches("weatherEvent");

const isJinAirdrop = (state: MachineState) => state.matches("jinAirdrop");
const isLinkWallet = (state: MachineState) => state.matches("linkWallet");
const isStarterOffer = (state: MachineState) => state.matches("starterOffer");
const isRoninMigration = (state: MachineState) =>
  state.matches("roninMigration");
const _isVisiting = (state: MachineState) =>
  state.context.visitorId !== undefined;

/**
 * Which buildings with an interior are ready, for GameContent's route table.
 * Selected as values so a harvest or any other transition that leaves them
 * alone does not re-render every route.
 */
const isReady = (buildings?: PlacedItem[]) =>
  !!buildings && isBuildingReady(buildings);

const _routeAccess = (state: MachineState) => {
  const { buildings } = state.context.state;
  return {
    GreenHouse: isReady(buildings.Greenhouse),
    Barn: isReady(buildings.Barn),
    Pigpen: isReady(buildings.Pigpen),
    HenHouse: isReady(buildings["Hen House"]),
    PetHouse: isReady(buildings["Pet House"]),
  };
};
type RouteAccess = ReturnType<typeof _routeAccess>;

const sameRouteAccess = (a: RouteAccess, b: RouteAccess) =>
  a.GreenHouse === b.GreenHouse &&
  a.Barn === b.Barn &&
  a.Pigpen === b.Pigpen &&
  a.HenHouse === b.HenHouse &&
  a.PetHouse === b.PetHouse;

const GameContent: React.FC = () => {
  const { gameService } = useContext(Context);

  const isVisiting = useSelector(gameService, _isVisiting);

  const landToVisitNotFound = useSelector(gameService, isLandToVisitNotFound);
  const { t } = useAppTranslation();
  // Fixed for the page load [lib/farmRenderer].
  const phaserFarm = isPhaserFarm;
  const routeAccess = useSelector(gameService, _routeAccess, sameRouteAccess);

  const hasAccess = (pathName: keyof RouteAccess) => routeAccess[pathName];

  if (landToVisitNotFound) {
    return (
      <>
        <div className="absolute z-20">
          <VisitingHud />
        </div>
        <div className="relative">
          <Modal show backdrop={false}>
            <Panel
              bumpkinParts={{
                body: "Beige Farmer Potion",
                hair: "Rancher Hair",
                pants: "Farmer Overalls",
                shirt: "Red Farmer Shirt",
                tool: "Farmer Pitchfork",
                background: "Farm Background",
                shoes: "Black Farmer Boots",
              }}
            >
              <div className="flex flex-col items-center">
                <h2 className="text-center">
                  {t("visitislandNotFound.title")}
                </h2>
                <img src={land} className="h-9 my-3" />
              </div>
              <VisitLandExpansionForm />
            </Panel>
          </Modal>
        </div>
      </>
    );
  }

  if (isVisiting) {
    return (
      <>
        <div className="absolute z-10 w-full h-full">
          <Routes>
            <Route
              path="/:id"
              element={phaserFarm ? <FarmPhaser key="visit" /> : <Land />}
            />
            <Route
              path="/:id/home"
              element={phaserFarm ? <FarmPhaser surface="home" /> : <Home />}
            />
            {hasAccess("PetHouse") && (
              <Route
                path="/:id/pet-house"
                element={
                  phaserFarm ? (
                    <FarmPhaser surface="petHouse" />
                  ) : (
                    <PetHouseInside />
                  )
                }
              />
            )}
          </Routes>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="absolute w-full h-full z-10">
        <Routes>
          <Route path="/" element={phaserFarm ? <FarmPhaser /> : <Land />}>
            <Route path="marketplace/*" element={<Marketplace />} />
          </Route>
          {/* Legacy route, kept for old links. */}
          <Route
            path="/farm"
            element={phaserFarm ? <FarmPhaser /> : <Land />}
          />
          <Route
            path="/home"
            element={phaserFarm ? <FarmPhaser surface="home" /> : <Home />}
          />
          {hasAccess("GreenHouse") && (
            <Route
              path="/greenhouse"
              element={
                phaserFarm ? (
                  <FarmPhaser surface="greenhouse" />
                ) : (
                  <GreenhouseInside />
                )
              }
            />
          )}
          {hasAccess("Barn") && (
            <Route
              path="/barn"
              element={
                phaserFarm ? <FarmPhaser surface="barn" /> : <BarnInside />
              }
            />
          )}
          {hasAccess("Pigpen") && (
            <Route
              path="/pigpen"
              element={
                phaserFarm ? <FarmPhaser surface="pigpen" /> : <PigpenInside />
              }
            />
          )}
          {hasAccess("HenHouse") && (
            <Route
              path="/hen-house"
              element={
                phaserFarm ? (
                  <FarmPhaser surface="henHouse" />
                ) : (
                  <HenHouseInside />
                )
              }
            />
          )}
          {hasAccess("PetHouse") && (
            <Route
              path="/pet-house"
              element={
                phaserFarm ? (
                  <FarmPhaser surface="petHouse" />
                ) : (
                  <PetHouseInside />
                )
              }
            />
          )}
          <Route
            path="*"
            element={
              <Ocean>
                <IslandNotFound />
              </Ocean>
            }
          />
        </Routes>
      </div>
    </>
  );
};

export const Game: React.FC = () => {
  // Fetch the engine chunk behind the loading screen. Started any later (once
  // GameContent mounts) the farm route had nothing to show until it arrived.
  useEffect(() => {
    if (isPhaserFarm) void preloadFarmPhaser();
  }, []);

  return (
    <GameWrapper>
      <GameContent />
    </GameWrapper>
  );
};

const _showPWAInstallPrompt = (state: AuthMachineState) =>
  state.context.showPWAInstallPrompt;

export const GameWrapper: React.FC<React.PropsWithChildren> = ({
  children,
}) => {
  const { authService } = useContext(AuthProvider.Context);
  const { gameService } = useContext(Context);
  const pwaInstallRef = usePWAInstall();

  const loading = useSelector(gameService, isLoading);
  const welcome = useSelector(gameService, isWelcome);
  const termsAndConditions = useSelector(gameService, isTermsAndConditions);
  const portalling = useSelector(gameService, isPortalling);
  const trading = useSelector(gameService, isTrading);
  const traded = useSelector(gameService, isTraded);
  const listing = useSelector(gameService, isListing);
  const listed = useSelector(gameService, isListed);
  const deletingListing = useSelector(gameService, isDeletingListing);
  const listingDeleted = useSelector(gameService, isListingDeleted);
  const sniped = useSelector(gameService, isSniped);
  const tradeAlreadyFulfilled = useSelector(
    gameService,
    isTradeAlreadyFulfilled,
  );
  const marketPriceChanged = useSelector(gameService, hasMarketPriceChanged);
  const refreshing = useSelector(gameService, isRefreshing);
  const buyingSFL = useSelector(gameService, isBuyingSFL);
  const error = useSelector(gameService, isError);
  const purchasing = useSelector(gameService, isPurchasing);
  const swarming = useSelector(gameService, isSwarming);
  const captcha = useSelector(gameService, isCaptcha);
  const coolingDown = useSelector(gameService, isCoolingDown);
  const depositing = useSelector(gameService, isDepositing);
  const loadingLandToVisit = useSelector(gameService, isLoadingLandToVisit);
  const loadingSession = useSelector(gameService, isLoadingSession);
  const state = useSelector(gameService, currentState);
  const errorCode = useSelector(gameService, getErrorCode);
  const actions = useSelector(gameService, getActions);
  const draftActions = useSelector(gameService, getDraftActions);
  const transacting = useSelector(gameService, isTransacting);
  const claimingAuction = useSelector(gameService, isClaimAuction);
  const refundAuction = useSelector(gameService, isRefundingAuction);
  const promo = useSelector(gameService, isPromoing);
  const blacklisted = useSelector(gameService, isBlacklisted);
  const banReason = useSelector(gameService, getBanReason);
  const banMessage = useSelector(gameService, getBanMessage);
  const airdrop = useSelector(gameService, hasAirdrop);
  const onChainRaffleAcknowledgment = useSelector(
    gameService,
    isOnChainRaffleAcknowledgment,
  );
  const showOffers = useSelector(gameService, hasFulfilledOffers);
  const vip = useSelector(gameService, hasVipNotification);
  const playing = useSelector(gameService, isPlaying);
  const hasSomethingArrived = useSelector(gameService, somethingArrived);
  const hasBBs = useSelector(gameService, showGems);
  const hasCommunityCoin = useSelector(gameService, showCommunityCoin);
  const showReferralRewards = useSelector(gameService, _showReferralRewards);
  const referralsAnnouncement = useSelector(
    gameService,
    isReferralsAnnouncement,
  );
  const effectPending = useSelector(gameService, isEffectPending);
  const effectSuccess = useSelector(gameService, isEffectSuccess);
  const effectFailed = useSelector(gameService, isEffectFailed);
  const showSales = useSelector(gameService, hasMarketplaceSales);
  const competition = useSelector(gameService, isCompetition);
  const seasonChanged = useSelector(gameService, isSeasonChanged);
  const calendarEvent = useSelector(gameService, isCalendarEvent);
  const weatherEvent = useSelector(gameService, isWeatherEvent);
  const jinAirdrop = useSelector(gameService, isJinAirdrop);
  const showPWAInstallPrompt = useSelector(authService, _showPWAInstallPrompt);
  const linkWallet = useSelector(gameService, isLinkWallet);
  const tradesCleared = useSelector(gameService, isTradesCleared);
  const isVisiting = useSelector(gameService, _isVisiting);
  const dailyReward = useSelector(gameService, isDailyReward);
  const starterOffer = useSelector(gameService, isStarterOffer);
  const roninMigration = useSelector(gameService, isRoninMigration);
  const { t } = useAppTranslation();

  useInterval(() => {
    gameService.send("SAVE");
  }, AUTO_SAVE_INTERVAL);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      // Unsent live actions, or an unsaved landscaping draft.
      if (actions.length === 0 && draftActions.length === 0) return;

      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    // cleanup on every gameState update
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [actions, draftActions]);

  useEffect(() => {
    const save = () => {
      gameService.send("SAVE");
    };

    window.addEventListener("blur", save);

    // cleanup on every gameState update
    return () => {
      window.removeEventListener("blur", save);

      // Do a final save
      save();
    };
  }, []);

  useEffect(() => {
    if (playing && showPWAInstallPrompt) {
      pwaInstallRef.current?.showDialog();

      authService.send("PWA_INSTALL_PROMPT_SHOWN");

      fixInstallPromptTextStyles();
    }
  }, [playing, pwaInstallRef, showPWAInstallPrompt]);

  if (loadingSession || loadingLandToVisit || portalling) {
    return (
      <>
        {/* First child here and in the main render, so React keeps the same
            instance (and its socket) across the switch. */}
        <SessionWatcher />
        <Ocean>
          <Modal show backdrop={false}>
            <div
              className={classNames(
                "relative flex items-center justify-center mb-4 w-full -mt-12 max-w-xl transition-opacity duration-500 opacity-100",
              )}
            >
              <div className="w-[90%] relative">
                <img
                  src={SUNNYSIDE.fx.sparkle}
                  className="absolute animate-pulse"
                  style={{
                    width: `${PIXEL_SCALE * 8}px`,
                    top: `${PIXEL_SCALE * 0}px`,
                    right: `${PIXEL_SCALE * 0}px`,
                  }}
                />
                <>
                  {hasFeatureAccess(TEST_FARM, "EASTER") ? (
                    <img
                      id="logo"
                      src={SUNNYSIDE.brand.easterlogo}
                      className="w-full"
                    />
                  ) : (
                    <img
                      id="logo"
                      src={SUNNYSIDE.brand.logo}
                      className="w-full"
                    />
                  )}
                  <div className="flex justify-center">
                    <Label type="default" className="font-secondary">
                      {CONFIG.RELEASE_VERSION?.split("-")[0]}
                    </Label>
                    {hasFeatureAccess(TEST_FARM, "EASTER") && (
                      <Label
                        secondaryIcon={SUNNYSIDE.icons.stopwatch}
                        type="vibrant"
                        className="ml-2"
                      >
                        {t("event.Easter")}
                      </Label>
                    )}
                  </div>
                </>
              </div>
            </div>
            <Panel>
              <Loading />
            </Panel>
            <SystemMessageWidget />
          </Modal>
        </Ocean>
      </>
    );
  }

  if (blacklisted) {
    return (
      <Ocean>
        <Modal show backdrop={false}>
          <Panel>
            <Blacklisted banReason={banReason} banMessage={banMessage} />
          </Panel>
        </Modal>
      </Ocean>
    );
  }

  const stateValue =
    typeof state === "object"
      ? (Object.keys(state)[0] as StateValues)
      : (state as StateValues);

  const onHide = (): (() => void) | undefined => {
    if (
      listed ||
      listingDeleted ||
      traded ||
      sniped ||
      marketPriceChanged ||
      tradeAlreadyFulfilled
    ) {
      gameService.send("CONTINUE");
    } else {
      return undefined;
    }
  };

  const effectTranslationKey = camelToDotCase(
    stateValue as string,
  ) as TranslationKeys;

  let effectText = t(effectTranslationKey);

  if (effectText === effectTranslationKey) {
    effectText = t("loading");
  }

  return (
    <>
      <SessionWatcher />
      <ToastProvider>
        <ToastPanel />

        <Modal show={SHOW_MODAL[stateValue as StateValues]} onHide={onHide}>
          <Panel
            bumpkinParts={error ? NPC_WEARABLES["worried pete"] : undefined}
          >
            {/* Effects */}
            {effectPending && <Loading text={effectText} />}
            {effectSuccess &&
              (EFFECT_SUCCESS_COMPONENTS[stateValue as StateValues] ?? (
                <EffectSuccess state={stateValue} />
              ))}
            {effectFailed && (
              <ErrorMessage errorCode={errorCode as ErrorCode} />
            )}

            {loading && <Loading />}
            {refreshing && <Refreshing />}
            {buyingSFL && <AddingSFL />}
            {error && <ErrorMessage errorCode={errorCode as ErrorCode} />}
            {purchasing && <Purchasing />}
            {swarming && <Swarming />}
            {captcha && <Captcha />}
            {coolingDown && <Cooldown />}
            {dailyReward && <DailyRewardClaim showClose />}
            {transacting && <Transaction />}
            {welcome && <Welcome />}
            {termsAndConditions && <TermsAndConditions />}
            {depositing && <Loading text={t("depositing")} />}
            {trading && <Loading text={t("trading")} />}
            {traded && <Traded />}
            {listing && <Loading text={t("listing")} />}
            {listed && <Listed />}
            {deletingListing && <Loading text={t("deleting.listing")} />}
            {listingDeleted && <ListingDeleted />}
            {sniped && <Sniped />}
            {tradeAlreadyFulfilled && <TradeAlreadyFulfilled />}
            {marketPriceChanged && <PriceChange />}
            {promo && <Promo />}
            {airdrop && <AirdropPopup />}
            {showOffers && <OffersAcceptedPopup />}
            {showSales && <MarketplaceSalesPopup />}
            {tradesCleared && <TradesCleared />}
            {vip && <VIPOffer />}
            {starterOffer && <StarterOfferModal />}
            {hasSomethingArrived && <SomethingArrived />}
            {hasBBs && <Gems />}
            {hasCommunityCoin && <LoveCharm />}
            {jinAirdrop && <RoninJinClaim />}
            {showReferralRewards && <ClaimReferralRewards />}
            {linkWallet && <MigrateToLinkedWallet />}
          </Panel>
        </Modal>

        {claimingAuction && <ClaimAuction />}
        {refundAuction && <RefundAuction />}
        {onChainRaffleAcknowledgment && <OnChainRaffleRewardModal />}
        {seasonChanged && <SeasonChanged />}
        {roninMigration && <RoninWaypointLoginModal />}
        {calendarEvent && <CalendarEvent />}
        {weatherEvent && <WeatherEventPopup />}
        {/* Always mounted so it can play the cloud dispersal after `dailyReset` exits; the clouds themselves only mount around the reset */}
        <DailyResetModal />
        {referralsAnnouncement && <ReferralsAnnouncement />}
        {competition && (
          <Modal show onHide={() => gameService.send("ACKNOWLEDGE")}>
            <CompetitionModal
              competitionName="BUILDING_FRIENDSHIPS"
              onClose={() => gameService.send("ACKNOWLEDGE")}
            />
          </Modal>
        )}
        <Introduction />
        <NewMail />
        <YearInReviewPrompt />
        <YearInReview />

        <RewardBox />
        <RevealPet />

        {children}
      </ToastProvider>
      {/* Handles daily reset */}
      <DailyReset />
    </>
  );
};
