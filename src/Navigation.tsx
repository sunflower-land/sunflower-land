import React, { Suspense, lazy, useContext, useEffect, useState } from "react";
import { useSelector } from "@xstate/react";
import { Routes, Route, HashRouter } from "react-router";

import * as AuthProvider from "features/auth/lib/Provider";

import { Splash } from "features/auth/components/Splash";
import { Auth } from "features/auth/Auth";
import { ConsentBanner } from "features/auth/components/ConsentBanner";
import { Forbidden } from "features/auth/components/Forbidden";
import { LandExpansion } from "features/game/expansion/LandExpansion";
import { CONFIG } from "lib/config";
import { Builder } from "features/builder/Builder";
import type { AuthMachineState } from "features/auth/lib/authMachine";
import { ZoomProvider } from "components/ZoomProvider";
import { LoadingFallback } from "./LoadingFallback";
import { Panel } from "components/ui/Panel";
import { Modal } from "components/ui/Modal";
import { PWAInstallProvider } from "features/pwa/PWAInstallProvider";
import { useAppTranslation } from "lib/i18n/useAppTranslations";

import { SUNNYSIDE } from "assets/sunnyside";
import { INITIAL_FARM, PIXEL_SCALE } from "features/game/lib/constants";
import classNames from "classnames";
import { Marketplace } from "features/marketplace/Marketplace";
import { LedgerDashboardProfile } from "features/ledgerDashboard/LedgerDashboardProfile";
import { hasFeatureAccess } from "lib/flags";
import { GameProvider } from "features/game/GameProvider";
import { FlowerDashboard } from "features/flowerDashboard/FlowerDashboard";
import { YearInReviewPage } from "features/yearInReview/YearInReviewPage";
import { EconomyDashboard } from "features/economyDashboard/EconomyDashboard";
import { RetentionDashboard } from "features/retentionDashboard/RetentionDashboard";
import { ChapterDashboard } from "features/chapterDashboard/ChapterDashboard";
import { EconomyHub } from "features/economyHub/EconomyHub";
import { GameWrapper } from "features/game/expansion/Game";
import { Interior } from "features/interior/Interior";
import { PhaserInteriorRoute } from "features/farmEngine/lazyFarm";
import { LevelOne } from "features/interior/LevelOne";
import { Cave } from "features/cave/Cave";
import { ModalProvider } from "features/game/components/modal/ModalProvider";
import { FeedProvider } from "features/social/FeedContext";
import { MinigameDashboard } from "features/minigame/MinigameDashboard";
import {
  PlayerEconomyEditor,
  PlayerEconomyEditorCreate,
  PlayerEconomyEditorEdit,
} from "features/playerEconomyEditor/PlayerEconomyEditor";

// Lazy load routes
const World = lazy(() =>
  import("features/world/World").then((m) => ({ default: m.World })),
);

const GiveawayApp = lazy(() =>
  import("features/giveaway/GiveawayApp").then((m) => ({
    default: m.GiveawayApp,
  })),
);

// Only reached from the Kingdom noticeboard, so keep it out of the startup bundle
const HallOfFame = lazy(() =>
  import("features/hallOfFame/HallOfFame").then((m) => ({
    default: m.HallOfFame,
  })),
);

const selectState = (state: AuthMachineState) => ({
  isAuthorised: state.matches("connected"),
  isVisiting: state.matches("visiting"),
});

/**
 * Entry point for game which reflects the user session state
 * Controls flow of authorised and unauthorised games
 */
export const Navigation: React.FC = () => {
  const { t } = useAppTranslation();
  const { authService } = useContext(AuthProvider.Context);
  const [showConnectionModal, setShowConnectionModal] = useState(
    // Check if online on initial load
    !navigator.onLine ? true : false,
  );
  const [landingImageLoaded, setLandingImageLoaded] = useState(false);

  const state = useSelector(authService, selectState);
  const showGame = state.isAuthorised || state.isVisiting;

  useEffect(() => {
    // Testing - don't show connection modal when in UI mode
    if (!CONFIG.API_URL) return;

    const handleOffline = () => {
      setShowConnectionModal(true);
    };

    const handleOnline = async () => {
      const response = await fetch(".");
      // Verify we get a valid response from the server
      if (response.status >= 200 && response.status < 500) {
        setShowConnectionModal(false);
      }
    };

    // Set up listeners to watch for connection changes
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  return (
    <>
      <HashRouter>
        <Suspense fallback={<LoadingFallback />}>
          <Routes>
            {/* Public routes that don't require authentication */}
            <Route path="/flower-dashboard" element={<FlowerDashboard />} />

            {/* Protected routes that require authentication */}
            <Route
              path="/*"
              element={
                <>
                  <Auth showOfflineModal={showConnectionModal} />
                  <ConsentBanner />
                  {showGame ? (
                    <PWAInstallProvider>
                      <GameProvider>
                        <ZoomProvider>
                          <FeedProvider>
                            <ModalProvider>
                              <Modal show={showConnectionModal}>
                                <Panel>
                                  <div className="text-sm p-1 mb-1">
                                    {t("welcome.offline")}
                                  </div>
                                </Panel>
                              </Modal>
                              <Routes>
                                {/* Forbid entry to Goblin Village when in Visiting State show Forbidden screen */}
                                {!state.isVisiting && (
                                  <Route
                                    path="/goblins"
                                    element={
                                      <Splash>
                                        <Forbidden
                                          onClose={() => {
                                            authService.send("RETURN");
                                          }}
                                        />
                                      </Splash>
                                    }
                                  />
                                )}
                                <Route
                                  path="/world"
                                  element={<World key="world" />}
                                >
                                  <Route
                                    path="marketplace/*"
                                    element={
                                      <div className="absolute inset-0 z-50">
                                        <Marketplace />
                                      </div>
                                    }
                                  />
                                  <Route
                                    path="chapter"
                                    element={
                                      <div className="absolute inset-0 z-50">
                                        <ChapterDashboard />
                                      </div>
                                    }
                                  />
                                  <Route
                                    path="hall-of-fame"
                                    element={
                                      <div className="absolute inset-0 z-50">
                                        <HallOfFame />
                                      </div>
                                    }
                                  />
                                  <Route path=":name" element={null} />
                                </Route>
                                <Route
                                  path="/community/:name"
                                  element={
                                    <World key="community" isCommunity />
                                  }
                                />
                                <Route
                                  path="/visit/*"
                                  element={<LandExpansion key="visit" />}
                                />

                                {CONFIG.NETWORK === "amoy" && (
                                  <Route
                                    path="/builder"
                                    element={<Builder key="builder" />}
                                  />
                                )}
                                {hasFeatureAccess(INITIAL_FARM, "LEDGER") && (
                                  <>
                                    <Route
                                      path="/ledger-dashboard/:id"
                                      element={
                                        <LedgerDashboardProfile key="ledger-dashboard" />
                                      }
                                    />
                                  </>
                                )}
                                {/* Internal flower-dashboard route with game contexts */}
                                <Route
                                  path="/game/flower-dashboard"
                                  element={<FlowerDashboard />}
                                />
                                <Route
                                  path="/game/economy-dashboard"
                                  element={<EconomyDashboard />}
                                />
                                <Route
                                  path="/game/retention-dashboard"
                                  element={<RetentionDashboard />}
                                />
                                <Route
                                  path="/chapter"
                                  element={
                                    <GameWrapper>
                                      <ChapterDashboard />
                                    </GameWrapper>
                                  }
                                />
                                <Route
                                  path="/year-in-review"
                                  element={
                                    <GameWrapper>
                                      <YearInReviewPage />
                                    </GameWrapper>
                                  }
                                />
                                <Route
                                  path="/game/chapter"
                                  element={
                                    <GameWrapper>
                                      <ChapterDashboard />
                                    </GameWrapper>
                                  }
                                />
                                <Route
                                  path="/economy-hub"
                                  element={
                                    <GameWrapper>
                                      <EconomyHub />
                                    </GameWrapper>
                                  }
                                />
                                <Route
                                  path="/economy/:slug"
                                  element={<MinigameDashboard />}
                                />
                                <Route
                                  path="/economy-editor"
                                  element={<PlayerEconomyEditor />}
                                />
                                <Route
                                  path="/economy-editor/create"
                                  element={<PlayerEconomyEditorCreate />}
                                />
                                <Route
                                  path="/economy-editor/edit/:slug"
                                  element={<PlayerEconomyEditorEdit />}
                                />
                                <Route
                                  path="/giveaway/play/:id"
                                  element={
                                    <GameWrapper>
                                      <GiveawayApp />
                                    </GameWrapper>
                                  }
                                />
                                <Route
                                  path="/interior"
                                  element={
                                    <GameWrapper>
                                      <PhaserInteriorRoute
                                        floor="interior"
                                        fallback={<Interior />}
                                      />
                                    </GameWrapper>
                                  }
                                />
                                <Route
                                  path="/level_one"
                                  element={
                                    <GameWrapper>
                                      <PhaserInteriorRoute
                                        floor="level_one"
                                        fallback={<LevelOne />}
                                      />
                                    </GameWrapper>
                                  }
                                />
                                <Route
                                  path="/cave"
                                  element={
                                    <GameWrapper>
                                      <PhaserInteriorRoute
                                        floor="cave"
                                        fallback={<Cave />}
                                      />
                                    </GameWrapper>
                                  }
                                />
                                {/*
                                  Visiting someone with the interiors experiment
                                  on lands here rather than on their /home.

                                  Deliberately top-level rather than inside
                                  Game's visiting <Routes>: that tree renders
                                  inside LandExpansion's ScrollContainer and
                                  GameBoard, and GameBoard already applies the
                                  ZoomContext scale. Interior/LevelOne bring
                                  their own scroll container and their own
                                  scaled canvas, so nesting them there gives
                                  two scrollers and a doubled zoom. React
                                  Router ranks these above the `/visit/*`
                                  LandExpansion route, so they win regardless
                                  of ordering.
                                */}
                                <Route
                                  path="/visit/:id/interior"
                                  element={
                                    <GameWrapper>
                                      <PhaserInteriorRoute
                                        floor="interior"
                                        fallback={<Interior />}
                                      />
                                    </GameWrapper>
                                  }
                                />
                                <Route
                                  path="/visit/:id/level_one"
                                  element={
                                    <GameWrapper>
                                      <PhaserInteriorRoute
                                        floor="level_one"
                                        fallback={<LevelOne />}
                                      />
                                    </GameWrapper>
                                  }
                                />
                                <Route
                                  path="*"
                                  element={<LandExpansion key="land" />}
                                />
                              </Routes>
                            </ModalProvider>
                          </FeedProvider>
                        </ZoomProvider>
                      </GameProvider>
                    </PWAInstallProvider>
                  ) : (
                    <div
                      style={{
                        width: "100vw",
                        height: "100vh",
                        position: "relative",
                        overflow: "hidden",
                        backgroundColor: "#63c74d",
                        backgroundImage: `url(${SUNNYSIDE.brand.greenBg})`,
                        backgroundRepeat: "repeat",
                        backgroundSize: `${PIXEL_SCALE * 64}px`,
                        imageRendering: "pixelated",
                        filter: "brightness(0.7)",
                      }}
                    >
                      <img
                        src={SUNNYSIDE.brand.landing}
                        alt="Landing image"
                        className={classNames("transition-opacity", {
                          "opacity-0": !landingImageLoaded,
                          "opacity-100": landingImageLoaded,
                        })}
                        style={{
                          position: "absolute",
                          top: "50%",
                          left: "50%",
                          transform: "translate(-50%, -50%)",
                          width: `${PIXEL_SCALE * 640}px`,
                          maxWidth: "none",
                          maxHeight: "none",
                          transitionDuration: "1s",
                        }}
                        onLoad={() => setLandingImageLoaded(true)}
                      />
                    </div>
                  )}
                </>
              }
            />
          </Routes>
        </Suspense>
      </HashRouter>
    </>
  );
};
