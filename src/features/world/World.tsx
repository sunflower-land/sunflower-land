import { Context } from "features/game/GameProvider";
import { CONFIG } from "lib/config";
import { ModalProvider } from "features/game/components/modal/ModalProvider";
import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { PhaserComponent } from "./Phaser";
import { useActorRef, useSelector } from "@xstate/react";
import type { MachineState } from "features/game/lib/gameMachine";
import { Modal } from "components/ui/Modal";
import { Panel } from "components/ui/Panel";
import { Outlet, useLocation, useNavigate, useParams } from "react-router";
import type { SceneId } from "./mmoMachine";
import { SUNNYSIDE } from "assets/sunnyside";
import PubSub from "pubsub-js";

import {
  type MachineInterpreter as MMOMachineInterpreter,
  mmoMachine,
  type MachineState as MMOMachineState,
} from "./mmoMachine";
import * as AuthProvider from "features/auth/lib/Provider";
import { Ocean } from "./ui/Ocean";
import { PickServer } from "./ui/PickServer";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { WorldIntroduction } from "./ui/WorldIntroduction";
import { FindBailey } from "./ui/FindBailey";
import { NewYearTiaraNotice } from "./ui/NewYearTiaraNotice";
import {
  acknowledgeNewYearNotice,
  hasNewYearTiara,
  hasReadNewYearNotice,
  isNewYearGiftOn,
} from "./lib/newYearGift";
import { mayorGuideManager } from "./ui/npcs/mayorGuide";
import { useStarterWeatherItem } from "features/game/expansion/components/temperateSeason/useStarterWeatherItem";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { GameWrapper } from "features/game/expansion/Game";

import { Loading } from "features/auth/components";
import type { GameState } from "features/game/types/game";
import { Forbidden } from "features/auth/components/Forbidden";
import {
  getAscensionLevel,
  meetsLevelRequirement,
} from "features/game/lib/level";
import { getActiveFloatingIsland } from "features/game/types/floatingIsland";
import { getPlayerBadgeKey } from "features/game/types/playerBadges";
import { useNow } from "lib/utils/hooks/useNow";
import { hasPlazaAccess } from "features/island/delivery/lib/onboarding";
import { adminFeatureFlag } from "lib/flags";
import { useVisiting } from "lib/utils/visitUtils";
import { useTimeBasedFeatureAccess } from "lib/utils/hooks/useTimeBasedFeatureAccess";
import type { AuthMachineState } from "features/auth/lib/authMachine";

interface Props {
  isCommunity?: boolean;
}

/**
 * Art mode (no API) loads one offline farm, so every tab would join the MMO
 * as the same player - and the island puzzles count players by farm id. Give
 * each tab its own id, kept for the tab's life, so one tester can open a few
 * tabs and be a crowd.
 */
function getArtModeFarmId(): number {
  const key = "art_mode_farm_id";

  try {
    const saved = Number(sessionStorage.getItem(key));
    if (saved > 0) return saved;

    const fresh = 1_000_000 + Math.floor(Math.random() * 1_000_000);
    sessionStorage.setItem(key, String(fresh));

    return fresh;
  } catch {
    return 1_000_000 + Math.floor(Math.random() * 1_000_000);
  }
}

export const WorldContext = createContext<{ isCommunity: boolean }>({
  isCommunity: false,
});

export const World: React.FC<Props> = ({ isCommunity = false }) => {
  return (
    <ModalProvider>
      <WorldContext.Provider value={{ isCommunity }}>
        <Explore />
        <div
          aria-label="World"
          className="fixed inset-safe-area pointer-events-none inset-safe-area"
          style={{ zIndex: 11 }}
        >
          <div
            onMouseDown={(e) => e.stopPropagation()}
            onMouseUp={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
            className="pointer-events-auto"
          >
            <Outlet />
          </div>
        </div>
      </WorldContext.Provider>
    </ModalProvider>
  );
};

const _isLoading = (state: MachineState) => state.matches("loading");
// Free of the game's own popups; a save in the background doesn't count
const _isPlaying = (state: MachineState) =>
  state.matches("playing") || state.matches("autosaving");
const _hasNewYearTiara = (state: MachineState) =>
  hasNewYearTiara(state.context.state);
const _farmId = (state: MachineState) => state.context.farmId;
const _rawToken = (state: AuthMachineState) => state.context.user.rawToken;

// MMO Machine
const _isConnected = (state: MMOMachineState) => state.matches("connected");
const _isKicked = (state: MMOMachineState) => state.matches("kicked");
const _isMMOInitialising = (state: MMOMachineState) =>
  state.matches("initialising");
const _isIntroducing = (state: MMOMachineState) =>
  state.matches("introduction");
const _sceneId = (state: MMOMachineState) => state.context.sceneId;

type MMOProps = { isCommunity: boolean };

const hasWorldLevel = (game: GameState, level: number) =>
  meetsLevelRequirement(
    getAscensionLevel({
      experience: game.bumpkin.experience ?? 0,
      ascensionLevel: game.island.ascensionLevel ?? 0,
    }),
    { ascension: 0, level },
  );

/** Live time-based flags the scene rules read; components can't call `hasTimeBasedFeatureAccess` */
type SceneFlags = { holiday2026: boolean };

const SCENE_ACCESS: Partial<
  Record<SceneId, (game: GameState, flags: SceneFlags) => boolean>
> = {
  goblin_house: (game) => game.faction?.name === "goblins",
  sunflorian_house: (game) => game.faction?.name === "sunflorians",
  bumpkin_house: (game) => game.faction?.name === "bumpkins",
  nightshade_house: (game) => game.faction?.name === "nightshades",
  love_island: (game) =>
    !!getActiveFloatingIsland({ state: game }) || !!adminFeatureFlag(game),
  infernos: (game) => hasWorldLevel(game, 30),
  plaza: (game) => hasPlazaAccess(game),
  kingdom: (game) => hasWorldLevel(game, 7),
  beach: (game) => hasWorldLevel(game, 4),
  woodlands: (game) => hasWorldLevel(game, 6),
  retreat: (game) => hasWorldLevel(game, 5),
  holiday_island_2026: (game, { holiday2026 }) =>
    holiday2026 && hasWorldLevel(game, 2),
};

/** Whether this farm may enter `scene` now; scenes without a rule are open. */
const _hasSceneAccess =
  (scene: SceneId | undefined, flags: SceneFlags) => (state: MachineState) =>
    !scene ||
    !SCENE_ACCESS[scene] ||
    !!SCENE_ACCESS[scene]?.(state.context.state, flags);

export const MMO: React.FC<MMOProps> = ({ isCommunity }) => {
  "use no memo";

  const { authService } = useContext(AuthProvider.Context);
  const rawToken = useSelector(authService, _rawToken);

  const { gameService } = useContext(Context);
  const farmId = useSelector(gameService, _farmId);
  // Read once: the MMO machine only takes these as its starting context.
  const [initialGame] = useState(() => gameService.getSnapshot().context);

  const { name } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { isVisiting } = useVisiting();
  const holiday2026 = useTimeBasedFeatureAccess("HOLIDAY_2026_EVENT_FLAG");
  const joinedAt = useNow();

  const mmoService = useActorRef(mmoMachine, {
    input: {
      jwt: rawToken,
      farmId: CONFIG.API_URL ? initialGame.farmId : getArtModeFarmId(),
      bumpkin: initialGame.state.bumpkin,
      pets: initialGame.state.pets,
      faction: initialGame.state.faction?.name,
      badge: getPlayerBadgeKey({ game: initialGame.state, now: joinedAt }),
      sceneId: (name ?? "plaza") as SceneId,
      experience: initialGame.state.bumpkin?.experience ?? 0,
      isCommunity,
      username: initialGame.state.username,
    },
  }) as unknown as MMOMachineInterpreter;
  const mmoSceneId = useSelector(mmoService, _sceneId);

  // Leave the room when the MMO unmounts (the service is stopped then)
  useEffect(() => {
    return () => {
      mmoService.getSnapshot().context.server?.leave();
    };
  }, [mmoService]);

  useEffect(() => {
    if (
      mmoSceneId &&
      !location.pathname.includes("marketplace") &&
      !location.pathname.includes("chapter") &&
      !location.pathname.includes("hall-of-fame")
    ) {
      navigate(`/world/${mmoSceneId}`);
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [mmoSceneId]);

  // If we're in visiting state but not on a visit route, redirect
  useEffect(() => {
    if (isVisiting && !location.pathname.includes("/visit/")) {
      navigate(`/visit/${farmId}`);
    }
  }, [isVisiting, location.pathname, navigate, farmId]);

  // We need to listen to events outside of MMO scope (Settings Panel)
  useEffect(() => {
    // Subscribe to the event
    const eventSubscription = PubSub.subscribe(
      "CHANGE_SERVER",
      (message: string, data?: any) => {
        mmoService.send({ type: "CHANGE_SERVER", serverId: data.serverId });
      },
    );

    return () => {
      PubSub.unsubscribe(eventSubscription);
    };
  }, []);

  const isInitialising = useSelector(mmoService, _isMMOInitialising);
  const isKicked = useSelector(mmoService, _isKicked);
  const isConnected = useSelector(mmoService, _isConnected);
  const isIntroducing = useSelector(mmoService, _isIntroducing);
  const isTraveling = isInitialising || isConnected || isKicked;
  const hasSceneAccess = useSelector(
    gameService,
    useMemo(
      () => _hasSceneAccess(name as SceneId | undefined, { holiday2026 }),
      [name, holiday2026],
    ),
  );

  // Arriving while the free weather item waits at Bailey's, the Mayor offers
  // to walk the player there. A threat that starts during the visit has its
  // own popup.
  const starter = useStarterWeatherItem();
  const [showFindBailey, setShowFindBailey] = useState(() => !!starter);
  // His offer waits until the plaza has loaded and he can set off, and for
  // any popup the game is showing, such as the threat's own
  const isPlaying = useSelector(gameService, _isPlaying);
  const canGuideToBailey = useSyncExternalStore(
    mayorGuideManager.subscribe,
    () => mayorGuideManager.npcs.includes("bailey"),
  );

  // The New Year tiara, once per device and after the Mayor's own offer
  const now = useNow({ live: true, intervalMs: 60 * 1000 });
  const ownsNewYearTiara = useSelector(gameService, _hasNewYearTiara);
  const [showTiaraNotice, setShowTiaraNotice] = useState(
    () => !hasReadNewYearNotice(),
  );
  const isPlazaReady = useSyncExternalStore(
    mayorGuideManager.subscribe,
    () => mayorGuideManager.npcs.length > 0,
  );
  const closeTiaraNotice = () => {
    acknowledgeNewYearNotice();
    setShowTiaraNotice(false);
  };

  if (isTraveling) {
    return <TravelScreen mmoService={mmoService} />;
  }

  if (!hasSceneAccess) {
    return (
      <Panel>
        <Forbidden
          onClose={() => {
            navigate(`/`);
          }}
        />
      </Panel>
    );
  }

  if (!mmoService.getSnapshot()) {
    return <></>;
  }

  // Otherwise if connected, return Plaza Screen
  return (
    <>
      <PhaserComponent
        mmoService={mmoService}
        isCommunity={isCommunity}
        route={name as SceneId}
      />

      <Modal
        show={
          showFindBailey &&
          !!starter &&
          isPlaying &&
          name === "plaza" &&
          !isIntroducing &&
          canGuideToBailey
        }
        onHide={() => setShowFindBailey(false)}
      >
        <FindBailey onClose={() => setShowFindBailey(false)} />
      </Modal>

      <Modal
        show={
          showTiaraNotice &&
          isNewYearGiftOn(now) &&
          !ownsNewYearTiara &&
          isPlaying &&
          name === "plaza" &&
          !isIntroducing &&
          isPlazaReady &&
          !(showFindBailey && !!starter)
        }
        onHide={closeTiaraNotice}
      >
        <NewYearTiaraNotice onClose={closeTiaraNotice} />
      </Modal>

      <Modal show={isIntroducing}>
        <WorldIntroduction
          onClose={(username: string) => {
            mmoService.send({ type: "CONTINUE", username });
            // BUG - need to call twice?
            mmoService.send({ type: "CONTINUE", username });
          }}
        />
      </Modal>
    </>
  );
};

interface TravelProps {
  mmoService: MMOMachineInterpreter;
}
export const TravelScreen: React.FC<TravelProps> = ({ mmoService }) => {
  const { t } = useAppTranslation();

  const isConnected = useSelector(mmoService, _isConnected);
  const isKicked = useSelector(mmoService, _isKicked);

  // Return kicked
  if (isKicked) {
    return (
      <Ocean>
        <Modal show>
          <Panel>
            {/* Kicked reasons */}
            <p className="">{t("chat.Kicked")}</p>
          </Panel>
        </Modal>
      </Ocean>
    );
  }

  if (isConnected) {
    return (
      <Ocean>
        <Modal show>
          <PickServer mmoService={mmoService} />
        </Modal>
      </Ocean>
    );
  }

  return (
    <Ocean>
      <Modal show backdrop={false}>
        <Panel>
          <Loading />
        </Panel>
      </Modal>
    </Ocean>
  );
};

export const Explore: React.FC = () => {
  const { gameService } = useContext(Context);
  const { isCommunity } = useContext(WorldContext);
  const isLoading = useSelector(gameService, _isLoading);

  return (
    <div
      className="bg-blue-600 w-full bg-repeat h-full flex relative items-center justify-center"
      style={{
        backgroundImage: `url(${SUNNYSIDE.decorations.ocean})`,
        backgroundSize: `${64 * PIXEL_SCALE}px`,
        imageRendering: "pixelated",
      }}
    >
      <GameWrapper>
        {!isLoading && <MMO isCommunity={isCommunity} />}
      </GameWrapper>
    </div>
  );
};
