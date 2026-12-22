import React, { Suspense, useContext, useEffect, useState } from "react";
import { useSelector } from "@xstate/react";
import { Routes, Route, HashRouter } from "react-router";

import * as AuthProvider from "features/auth/lib/Provider";

import { Splash } from "features/auth/components/Splash";
import { Auth } from "features/auth/Auth";
import { ConsentBanner } from "features/auth/components/ConsentBanner";
import { Forbidden } from "features/auth/components/Forbidden";
import { LandExpansion } from "features/game/expansion/LandExpansion";
import { CONFIG } from "lib/config";
import { lazyPage } from "lib/lazyPage";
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
import { hasFeatureAccess } from "lib/flags";
import { GameProvider } from "features/game/GameProvider";
import { GameWrapper } from "features/game/expansion/Game";
import { FarmPhaser } from "features/farmEngine/lazyFarm";
import { ModalProvider } from "features/game/components/modal/ModalProvider";
import { FeedProvider } from "features/social/FeedContext";

// Lazy load routes
const World = lazyPage("World", () =>
  import("features/world/World").then((m) => ({ default: m.World })),
);

const GiveawayApp = lazyPage("GiveawayApp", () =>
  import("features/giveaway/GiveawayApp").then((m) => ({
    default: m.GiveawayApp,
  })),
);

// Only reached from the Kingdom noticeboard, so keep it out of the startup bundle
const HallOfFame = lazyPage("HallOfFame", () =>
  import("features/hallOfFame/HallOfFame").then((m) => ({
    default: m.HallOfFame,
  })),
);

const Marketplace = lazyPage("Marketplace", () =>
  import("features/marketplace/Marketplace").then((m) => ({
    default: m.Marketplace,
  })),
);

const LedgerDashboardProfile = lazyPage("LedgerDashboardProfile", () =>
  import("features/ledgerDashboard/LedgerDashboardProfile").then((m) => ({
    default: m.LedgerDashboardProfile,
  })),
);

const FlowerDashboard = lazyPage("FlowerDashboard", () =>
  import("features/flowerDashboard/FlowerDashboard").then((m) => ({
    default: m.FlowerDashboard,
  })),
);

const EconomyDashboard = lazyPage("EconomyDashboard", () =>
  import("features/economyDashboard/EconomyDashboard").then((m) => ({
    default: m.EconomyDashboard,
  })),
);

const RetentionDashboard = lazyPage("RetentionDashboard", () =>
  import("features/retentionDashboard/RetentionDashboard").then((m) => ({
    default: m.RetentionDashboard,
  })),
);

const ChapterDashboard = lazyPage("ChapterDashboard", () =>
  import("features/chapterDashboard/ChapterDashboard").then((m) => ({
    default: m.ChapterDashboard,
  })),
);

const EconomyHub = lazyPage("EconomyHub", () =>
  import("features/economyHub/EconomyHub").then((m) => ({
    default: m.EconomyHub,
  })),
);

const MinigameDashboard = lazyPage("MinigameDashboard", () =>
  import("features/minigame/MinigameDashboard").then((m) => ({
    default: m.MinigameDashboard,
  })),
);

const PlayerEconomyEditor = lazyPage("PlayerEconomyEditor", () =>
  import("features/playerEconomyEditor/PlayerEconomyEditor").then((m) => ({
    default: m.PlayerEconomyEditor,
  })),
);

const PlayerEconomyEditorCreate = lazyPage("PlayerEconomyEditorCreate", () =>
  import("features/playerEconomyEditor/PlayerEconomyEditor").then((m) => ({
    default: m.PlayerEconomyEditorCreate,
  })),
);

const PlayerEconomyEditorEdit = lazyPage("PlayerEconomyEditorEdit", () =>
  import("features/playerEconomyEditor/PlayerEconomyEditor").then((m) => ({
    default: m.PlayerEconomyEditorEdit,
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
                                            authService.send({
                                              type: "RETURN",
                                            });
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
                                      <FarmPhaser surface="interior" />
                                    </GameWrapper>
                                  }
                                />
                                <Route
                                  path="/level_one"
                                  element={
                                    <GameWrapper>
                                      <FarmPhaser surface="level_one" />
                                    </GameWrapper>
                                  }
                                />
                                <Route
                                  path="/cave"
                                  element={
                                    <GameWrapper>
                                      <FarmPhaser surface="cave" />
                                    </GameWrapper>
                                  }
                                />
                                {/*
                                  Visiting someone with the interiors experiment
                                  on lands here rather than on their /home.
                                  React Router ranks these above the
                                  `/visit/*` LandExpansion route.
                                */}
                                <Route
                                  path="/visit/:id/interior"
                                  element={
                                    <GameWrapper>
                                      <FarmPhaser surface="interior" />
                                    </GameWrapper>
                                  }
                                />
                                <Route
                                  path="/visit/:id/level_one"
                                  element={
                                    <GameWrapper>
                                      <FarmPhaser surface="level_one" />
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
