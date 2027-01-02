/* oxlint-disable react-hooks/exhaustive-deps */
import { SUNNYSIDE } from "assets/sunnyside";
import classNames from "classnames";
import { Label } from "components/ui/Label";
import { InnerPanel } from "components/ui/Panel";
import { PIXEL_SCALE } from "features/game/lib/constants";
import React, {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { InteractionBubble } from "./components/InteractionBubble";
import { getRelativeTime } from "lib/utils/time";

import promote from "assets/icons/promote.webp";
import followIcon from "assets/icons/follow.webp";
import helpIcon from "assets/icons/help.webp";
import cheer from "assets/icons/cheer.webp";
import giftIcon from "assets/icons/gift.png";

import type { MachineState } from "features/game/lib/gameMachine";
import { Context } from "features/game/GameProvider";
import { useSelector } from "@xstate/react";
import { isMobile } from "mobile-device-detect";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useFeedInteractions } from "./hooks/useFeedInteractions";
import type { AuthMachineState } from "features/auth/lib/authMachine";
import * as AuthProvider from "features/auth/lib/Provider";
import { FeedSkeleton } from "./components/skeletons/FeedSkeleton";
import type { Interaction } from "./types/types";
import { NPCIcon } from "features/island/bumpkin/components/NPC";
import silhouette from "assets/npcs/silhouette.webp";
import { playerModalManager } from "./lib/playerModalManager";
import { useSocial } from "./hooks/useSocial";
import { useInView } from "react-intersection-observer";
import { Loading } from "features/auth/components";
import { FollowsIndicator } from "./components/FollowsIndicator";
import { FollowList } from "./components/FollowList";
import { useFeed } from "./FeedContext";
import { useOnMachineTransition } from "lib/utils/hooks/useOnMachineTransition";
import { playActionSound } from "lib/utils/actionSounds";
import { Button } from "components/ui/Button";
import socialPointsIcon from "assets/icons/social_score.webp";
import { discoveryModalManager } from "./lib/discoveryModalManager";
import { FeedFilters } from "./components/FeedFilters";
import { getFilter, storeFilter } from "./lib/persistFilter";
import { HelpInfoPopover } from "./components/HelpInfoPopover";
import { SearchBar } from "./components/SearchBar";
import type { Detail } from "./actions/getFollowNetworkDetails";
import { useNow } from "lib/utils/hooks/useNow";
import Decimal from "decimal.js-light";
import { getHelpLimit } from "features/game/types/monuments";
import { Modal } from "components/ui/Modal";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { PickServer } from "features/island/hud/components/settings-menu/plaza-settings/PickServer";
import {
  interactionBelongsInFeed,
  mergeFeedUpdate,
  milestoneBelongsInFeed,
} from "./lib/feedUpdates";
import type { Gift } from "features/game/types/playerGifts";
import { getGiftDay } from "features/game/types/playerGifts";
import { useGifts } from "./hooks/useGifts";
import { SendGiftModal } from "./components/SendGiftModal";
import { ClaimGiftModal } from "./components/ClaimGiftModal";
import { GiftReceivedCard } from "./components/GiftReceivedCard";
import { useSound } from "lib/utils/hooks/useSound";

type Props = {
  type: "world" | "local";
  showFeed: boolean;
  server?: string;
  setShowFeed: (showFeed: boolean) => void;
};

const SERVER_DISPLAY_NAMES: Record<string, string> = {
  sunflorea_bliss: "Bliss",
  sunflorea_dream: "Dream",
  sunflorea_oasis: "Plaza",
  sunflorea_brazil: "Brazil",
  sunflorea_magic: "Magic",
  sunflorea_kale: "Kale",
  sunflorea_flower: "Flower",
  sunflorea_stream: "Stream",
  "Bumpkin Plaza": "Plaza",
  "Bumpkin Bazaar": "Plaza",
};

const formatServerName = (server: string) =>
  SERVER_DISPLAY_NAMES[server] ??
  server
    .replace(/^sunflorea[_\s-]*/i, "")
    .replace(/^bumpkin[_\s-]*/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());

const _username = (state: MachineState) =>
  (state.context.visitorState ?? state.context.state).username;
const _farmId = (state: MachineState) =>
  state.context.visitorId ?? state.context.farmId;
const _cheersAvailable = (state: MachineState) =>
  (state.context.visitorState ?? state.context.state).inventory["Cheer"] ??
  new Decimal(0);
const _totalHelpedToday = (state: MachineState) =>
  state.context.totalHelpedToday;
const _game = (state: MachineState) =>
  state.context.visitorState ?? state.context.state;
const _token = (state: AuthMachineState) =>
  state.context.user.rawToken as string;

/**
 * Gifts that have already popped up this session. The feed remounts on every
 * scene change, so this lives outside it. Once closed, a gift waits in the
 * feed until the next load.
 */
const shownGifts = new Set<string>();

/**
 * A gift waits this long after the game is first playable before it pops up,
 * so it isn't one more popup on top of everything shown on login.
 */
const GIFT_POPUP_DELAY_MS = 60 * 1000;

/**
 * When the game first became playable for this farm. The feed remounts, and a
 * different farm can log in without a page reload, so it is kept per farm.
 */
let playingSince: { farmId: number; at: number } | undefined;

const _isPlaying = (state: MachineState) => state.matches("playing");

/** Gifts waiting to be opened are pinned above the feed, this many at a time */
const PINNED_GIFTS = 3;

const getUTCDateKey = (timestamp: number) =>
  new Date(timestamp).toISOString().split("T")[0];

export type FeedFilter = "all" | "help" | "chat" | "cheer" | "follow";
export type FeedFilterOption = {
  value: FeedFilter;
  label: string;
};

export const Feed: React.FC<Props> = ({
  showFeed,
  setShowFeed,
  server,
  type,
}) => {
  const [scrollContainer, setScrollContainer] = useState<HTMLDivElement | null>(
    null,
  );
  const { gameService } = useContext(Context);
  const button = useSound("button");
  const { authService } = useContext(AuthProvider.Context);

  const [showFollowing, setShowFollowing] = useState(false);
  const feedRef = useRef<HTMLDivElement>(null);
  const [selectedFilter, setSelectedFilter] = useState<FeedFilter>(getFilter());
  const [searchResults, setSearchResults] = useState<Detail[]>([]);
  const [showPickServer, setShowPickServer] = useState(false);

  const username = useSelector(gameService, _username);
  const token = useSelector(authService, _token);
  const farmId = useSelector(gameService, _farmId);
  const cheersAvailable = useSelector(gameService, _cheersAvailable);
  const totalHelpedToday = useSelector(gameService, _totalHelpedToday);
  const game = useSelector(gameService, _game);
  const helpLimit = getHelpLimit({ game });
  const helpRemaining =
    totalHelpedToday == null
      ? undefined
      : Math.max(helpLimit - totalHelpedToday, 0);
  const serverLabel = server ? formatServerName(server) : undefined;

  const { t } = useAppTranslation();

  const {
    feed,
    following,
    isLoadingInitialData,
    isLoadingMore,
    hasMore,
    loadMore,
    mutate,
  } = useFeedInteractions(token, farmId, selectedFilter, type === "world");
  const { setUnreadCount, lastAcknowledged, clearUnread } = useFeed();

  // Loaded for everyone: a player who can't send gifts can still be sent one
  const gifts = useGifts();
  const now = useNow({ live: true, intervalMs: 60_000 });
  /** The send modal, and who it opens on */
  const [sendingGift, setSendingGift] = useState<{ to?: number }>();
  const [openingGift, setOpeningGift] = useState<Gift>();
  const hasGiftToSend =
    !gifts.gifts?.sentToday ||
    getGiftDay(gifts.gifts.sentToday.sentAt) !== getGiftDay(now);

  const isPlaying = useSelector(gameService, _isPlaying);
  const playingAt =
    playingSince?.farmId === farmId ? playingSince.at : undefined;
  // Ticks until the popup delay is over, then stops
  const giftClock = useNow({
    live: true,
    intervalMs: 5_000,
    autoEndAt:
      playingAt === undefined ? undefined : playingAt + GIFT_POPUP_DELAY_MS,
  });

  useEffect(() => {
    if (isPlaying && playingAt === undefined) {
      playingSince = { farmId, at: giftClock };
    }
  }, [isPlaying, giftClock, farmId, playingAt]);

  const canPopUpGift =
    isPlaying &&
    playingAt !== undefined &&
    giftClock >= playingAt + GIFT_POPUP_DELAY_MS;

  // A gift pops up a while after login, only while playing, one at a time
  useEffect(() => {
    if (!canPopUpGift || openingGift || sendingGift || gifts.isVisiting) {
      return;
    }

    const gift = gifts.gifts?.received.find(({ id }) => !shownGifts.has(id));
    if (!gift) return;

    shownGifts.add(gift.id);
    // Opens once per gift, when its delay is up
    // oxlint-disable-next-line react-hooks/set-state-in-effect
    setOpeningGift(gift);
  }, [
    canPopUpGift,
    gifts.gifts?.received,
    gifts.isVisiting,
    openingGift,
    sendingGift,
  ]);

  const handleCloseFeed = (): void => {
    setShowFeed(false);
  };

  // Handle clicks outside the feed to close it
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        showFeed &&
        feedRef.current &&
        !feedRef.current.contains(event.target as Node)
      ) {
        handleCloseFeed();
      }
    };

    if (showFeed) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showFeed]);

  // Find number of unread and set unread count when the feed loads
  useEffect(() => {
    if (feed.length > 0 && !showFeed) {
      const unreadCount = feed.filter(
        (interaction) => interaction.createdAt > (lastAcknowledged ?? 0),
      ).length;

      setUnreadCount(unreadCount);
    }
  }, [feed.length]);

  useEffect(() => {
    if (showFeed) {
      clearUnread(0);
    }
  }, [showFeed]);

  // The feed stays mounted, so it can reopen on the Following list. While a
  // gift is waiting, open on the activity view instead, where gifts are pinned.
  const [wasFeedShown, setWasFeedShown] = useState(false);
  if (wasFeedShown !== showFeed) {
    setWasFeedShown(showFeed);
    // Only on opening, so the Following list can still be picked afterwards
    if (showFeed && gifts.gifts?.received.length) setShowFollowing(false);
  }

  useEffect(() => {
    storeFilter(selectedFilter);
  }, [selectedFilter]);

  useSocial({
    farmId,
    callbacks: {
      onInteraction: async (update) => {
        if (update.type === "gift") gifts.refresh();

        // Only the list for the selected filter takes the entry: a cheer has
        // no place under "Helped"
        if (
          !interactionBelongsInFeed({
            update,
            filter: selectedFilter,
            following,
          })
        ) {
          return;
        }

        await mutate((current) => mergeFeedUpdate(current, update), {
          revalidate: false,
        });
      },
      onMilestone: async (update) => {
        if (
          !milestoneBelongsInFeed({
            update,
            filter: selectedFilter,
            following,
            isWorldFeed: type === "world",
          })
        ) {
          return;
        }

        await mutate((current) => mergeFeedUpdate(current, update), {
          revalidate: false,
        });
      },
      onUnfollow: async () => {
        await mutate();
      },
      onFollow: async () => {
        await mutate();
      },
    },
  });

  useOnMachineTransition(
    gameService,
    "followingFarm",
    "followingFarmSuccess",
    mutate,
  );

  useOnMachineTransition(
    gameService,
    "followingFarmVisiting",
    "followingFarmVisitingSuccess",
    mutate,
  );

  useOnMachineTransition(
    gameService,
    "helpingFarm",
    "helpingFarmSuccess",
    mutate,
  );

  useOnMachineTransition(
    gameService,
    "cheeringFarm",
    "cheeringFarmSuccess",
    mutate,
  );

  useOnMachineTransition(
    gameService,
    "cheeringFarmVisiting",
    "cheeringFarmVisitingSuccess",
    mutate,
  );

  const handleInteractionClick = (interaction: Interaction) => {
    setShowFeed(false);
    playerModalManager.open({
      farmId: interaction.sender.id,
      username: interaction.sender.username,
      clothing: interaction.sender.clothing,
    });
  };

  const handleFollowingClick = (playerId: number) => {
    setShowFeed(false);
    setShowFollowing(true);
    playerModalManager.open({
      farmId: playerId,
    });
  };

  const handleFollowClick = (id: number) => {
    gameService.send({
      type: "farm.followed",
      effect: {
        type: "farm.followed",
        followedId: id,
      },
    });
    const sub = gameService.subscribe((s) => {
      if (s.matches("followingFarm") || s.matches("followingFarmVisiting"))
        return;
      sub.unsubscribe();
      if (
        s.matches("followingFarmSuccess") ||
        s.matches("followingFarmVisitingSuccess")
      )
        playActionSound("confirm");
    });
  };

  const handleServerLabelClick = () => {
    setShowPickServer(true);
  };

  const showMobileFeed = showFeed && isMobile;
  const showDesktopFeed = showFeed && !isMobile;
  const hideMobileFeed = !showFeed && isMobile;
  const hideDesktopFeed = !showFeed && !isMobile;

  return (
    <InnerPanel
      className={classNames(
        `fixed ${isMobile ? "w-[75%]" : "w-[320px]"} inset-safe-area m-2 z-30 transition-transform duration-200`,
        {
          "translate-x-0": showDesktopFeed || showMobileFeed,
          "-translate-x-[330px]": hideDesktopFeed,
          // Account for the margin
          "-translate-x-[110%]": hideMobileFeed,
        },
      )}
      divRef={feedRef}
    >
      <Modal show={showPickServer} onHide={() => setShowPickServer(false)}>
        <CloseButtonPanel
          title={t("gameOptions.plazaSettings.pickServer")}
          onClose={() => setShowPickServer(false)}
        >
          <PickServer onClose={() => setShowPickServer(false)} />
        </CloseButtonPanel>
      </Modal>
      {sendingGift && (
        <SendGiftModal
          gifts={gifts.gifts}
          loadFailed={gifts.loadFailed}
          canSend={gifts.canSend}
          initialFarmId={sendingGift.to}
          pending={gifts.pending}
          error={gifts.error}
          onReload={gifts.refresh}
          onSend={gifts.send}
          onSearch={gifts.search}
          onClose={() => setSendingGift(undefined)}
        />
      )}
      {openingGift && (
        <ClaimGiftModal
          gift={openingGift}
          profile={gifts.gifts?.profiles[openingGift.from]}
          canGiftBack={
            hasGiftToSend && !!gifts.gifts?.mutuals.includes(openingGift.from)
          }
          onGiftBack={() => {
            gifts.clearError();
            setSendingGift({ to: openingGift.from });
            setOpeningGift(undefined);
          }}
          onClose={() => setOpeningGift(undefined)}
        />
      )}
      <div className="flex flex-col gap-2 h-full w-full">
        <div className="sticky top-0 flex flex-col z-10 bg-[#e4a672]">
          <div className="flex items-center gap-2 pb-1">
            <div className="flex items-center w-full min-w-0 gap-2">
              {showFollowing && (
                <img
                  src={SUNNYSIDE.icons.arrow_left}
                  className="w-6"
                  alt="Back"
                  onClick={() => {
                    button.play();
                    setShowFollowing(false);
                  }}
                />
              )}
              <Label type="default">{t("feed")}</Label>
              <Label type="default" icon={SUNNYSIDE.icons.drag}>
                {`${helpRemaining ?? "--"}/${helpLimit}`}
              </Label>
              <Label type="default" icon={cheer}>
                {cheersAvailable.toNumber()}
              </Label>
              {serverLabel && (
                <button
                  type="button"
                  className="min-w-0 max-w-[56px] shrink cursor-pointer truncate bg-transparent p-0 text-left text-xxs hover:underline"
                  title={serverLabel}
                  onClick={handleServerLabelClick}
                >
                  {serverLabel}
                </button>
              )}
            </div>
            <img
              src={giftIcon}
              className={classNames("cursor-pointer shrink-0", {
                "opacity-50": !hasGiftToSend,
              })}
              alt={t("gifts.send.title")}
              title={t("gifts.send.title")}
              style={{ height: `${PIXEL_SCALE * 9}px` }}
              onClick={() => {
                gifts.clearError();
                // Picks up anyone followed since the gifts were loaded
                gifts.refresh();
                setSendingGift({});
              }}
            />
            <img
              src={SUNNYSIDE.icons.close}
              className="cursor-pointer"
              alt="Close"
              style={{
                width: `${PIXEL_SCALE * 9}px`,
                height: `${PIXEL_SCALE * 9}px`,
              }}
              onClick={handleCloseFeed}
            />
          </div>
          <div className="flex items-center justify-between gap-1 w-full mb-2">
            <div
              className="flex ml-1.5 items-center gap-1 text-xs underline cursor-pointer"
              onClick={() => {
                setShowFollowing(false);
                setShowFeed(false);
                playerModalManager.open({
                  farmId,
                });
              }}
            >
              <img
                src={SUNNYSIDE.icons.player_small}
                className="w-4 mt-1 whitespace-nowrap"
              />
              {t("myProfile")}
            </div>
            <FollowsIndicator
              showSingleBumpkin
              count={following.length}
              onClick={() => setShowFollowing(!showFollowing)}
              type="following"
              className="ml-1 -mr-3.5"
            />
          </div>
          <div className="flex items-center justify-between gap-1 w-full">
            <div
              className="flex ml-1.5 items-center gap-1 text-xs underline cursor-pointer"
              onClick={() => {
                setShowFollowing(false);
                setShowFeed(false);
                discoveryModalManager.open("leaderboard");
              }}
            >
              <img
                src={socialPointsIcon}
                className="w-4 mt-1 whitespace-nowrap"
              />
              {t("leaderboard")}
            </div>
            <div
              className="flex ml-1.5 mr-1 items-center gap-1 text-xs underline cursor-pointer whitespace-nowrap"
              onClick={() => {
                setShowFollowing(false);
                setShowFeed(false);
                discoveryModalManager.open("search");
              }}
            >
              {t("playerSearch.searchPlayer")}
              <img src={SUNNYSIDE.icons.search} className="w-4" />
            </div>
          </div>
        </div>
        {!showFollowing && (
          <FeedFilters
            options={[
              { value: "all", label: "All" },
              {
                value: "help",
                label: "Helped",
              },
              { value: "chat", label: "Chat" },
              {
                value: "cheer",
                label: "Cheered",
              },
              { value: "follow", label: "Follows" },
            ]}
            value={selectedFilter}
            onChange={(value) => setSelectedFilter(value)}
          />
        )}

        {showFollowing && (
          <>
            <SearchBar context="following" onSearchResults={setSearchResults} />
            <div
              ref={setScrollContainer}
              className="flex flex-col gap-2 overflow-hidden overflow-y-auto scrollable"
            >
              <FollowList
                loggedInFarmId={farmId}
                token={token}
                searchResults={searchResults}
                networkFarmId={farmId}
                networkList={following}
                networkCount={following.length}
                showLabel={false}
                networkType="following"
                scrollContainer={scrollContainer}
                navigateToPlayer={handleFollowingClick}
              />
            </div>
          </>
        )}

        {!showFollowing && !!gifts.gifts?.received.length && (
          <div className="flex flex-col gap-1 pr-1 shrink-0">
            {gifts.gifts.received.slice(0, PINNED_GIFTS).map((gift) => (
              <GiftReceivedCard
                key={gift.id}
                gift={gift}
                profile={gifts.gifts?.profiles[gift.from]}
                onOpen={() => setOpeningGift(gift)}
              />
            ))}
          </div>
        )}

        {!showFollowing && (
          <FeedContent
            feed={feed}
            following={following ?? []}
            username={username ?? `#${farmId}`}
            isLoadingInitialData={isLoadingInitialData}
            isLoadingMore={isLoadingMore}
            onFollowClick={handleFollowClick}
            hasMore={hasMore}
            loadMore={loadMore}
            onInteractionClick={handleInteractionClick}
            filter={selectedFilter}
          />
        )}
      </div>
    </InnerPanel>
  );
};

const HelpIconWithPopover: React.FC<{
  helpedThemToday: boolean;
}> = ({ helpedThemToday }) => {
  "use no memo";

  const [showPopover, setShowPopover] = useState(false);

  return (
    <div
      className="relative flex h-8 w-10 cursor-pointer items-center justify-center"
      onPointerOver={(e) => {
        if (e.pointerType === "mouse") {
          setShowPopover(true);
        }
      }}
      onPointerOut={(e) => {
        if (e.pointerType === "mouse") {
          setShowPopover(false);
        }
      }}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();

        setShowPopover(!showPopover);
        setTimeout(() => {
          setShowPopover(false);
        }, 1500);
      }}
      onClickCapture={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <img src={helpIcon} className="w-5 h-5" />
      <HelpInfoPopover
        className="absolute right-0 -top-6 z-20 w-max text-black"
        showPopover={showPopover}
        onHide={() => setShowPopover(false)}
        helpedThemToday={helpedThemToday}
      />
    </div>
  );
};

const OlderPostsSeparator: React.FC = () => {
  "use no memo";

  const { t } = useAppTranslation();

  return (
    <p className="text-xs text-center opacity-70 my-1">
      {t("feed.olderPosts")}
    </p>
  );
};

const CheerGivenIcon: React.FC = () => {
  "use no memo";

  return (
    <div
      className="flex h-8 w-10 items-center justify-center cursor-default"
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onClickCapture={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <img src={cheer} className="w-5 h-5" alt="" />
    </div>
  );
};

type FeedContentProps = {
  feed: Interaction[];
  following: number[];
  username: string;
  isLoadingInitialData: boolean;
  isLoadingMore: boolean;
  hasMore: boolean | undefined;
  filter: FeedFilter;
  onInteractionClick: (interaction: Interaction) => void;
  onFollowClick: (id: number) => void;
  loadMore: () => void;
};

const FeedContent: React.FC<FeedContentProps> = ({
  feed,
  following,
  username,
  isLoadingInitialData,
  onInteractionClick,
  onFollowClick,
  isLoadingMore,
  hasMore,
  loadMore,
  filter,
}) => {
  const [scrollContainer, setScrollContainer] = useState<HTMLDivElement | null>(
    null,
  );
  const loaderRef = useRef<HTMLDivElement>(null);
  const { t } = useAppTranslation();
  const [canPaginate, setCanPaginate] = useState(false);
  const [hasMeasuredScroll, setHasMeasuredScroll] = useState(false);
  // Minute granularity is plenty — todayKey only flips at UTC midnight, so a
  // 1s tick would reconcile the whole feed list every second for nothing.
  const now = useNow({ live: true, intervalMs: 60_000 });
  const todayKey = getUTCDateKey(now);

  // Intersection observer to load more interactions when the loader is in view
  const { ref: intersectionRef, inView } = useInView({
    root: scrollContainer,
    rootMargin: "0px",
    threshold: 0.1,
  });

  useLayoutEffect(() => {
    const el = scrollContainer;
    if (!el) return;
    // tiny buffer so off-by-1 doesn’t trigger
    // Measured on the page
    // oxlint-disable-next-line react-hooks/set-state-in-effect
    setCanPaginate(el.scrollHeight > el.clientHeight + 2);
    setHasMeasuredScroll(true);
  }, [scrollContainer, feed.length, filter]);

  useEffect(() => {
    scrollContainer?.scrollTo({ top: 0 });
  }, [scrollContainer, filter]);

  useEffect(() => {
    const shouldLoadMore =
      hasMore &&
      !isLoadingMore &&
      (inView || feed.length === 0 || (hasMeasuredScroll && !canPaginate));

    if (shouldLoadMore) {
      loadMore();
    }
  }, [
    canPaginate,
    hasMeasuredScroll,
    hasMore,
    inView,
    isLoadingMore,
    loadMore,
    feed.length,
  ]);

  const setRefs = useCallback(
    (node: HTMLDivElement | null) => {
      // Ref's from useRef needs to have the node assigned to `current`
      (loaderRef as any).current = node;
      // Callback refs, like the one from `useInView`, is a function that takes the node as an argument
      intersectionRef(node);
      return undefined;
    },
    [intersectionRef],
  );

  const handleFollowClick = (
    e: React.MouseEvent<HTMLButtonElement>,
    id: number,
  ) => {
    e.stopPropagation();
    onFollowClick(id);
  };
  if (isLoadingInitialData) {
    return <FeedSkeleton />;
  }

  if (feed.length === 0) {
    return (
      <div className="flex justify-center items-center h-full">
        {hasMore ? (
          <Loading dotsOnly />
        ) : (
          <Label type="default">{t("noActivity")}</Label>
        )}
      </div>
    );
  }

  return (
    <div
      ref={setScrollContainer}
      className="scrollable overflow-hidden overflow-y-auto"
    >
      <div className="flex flex-col gap-1 pr-1">
        {feed.map((interaction, index) => {
          const direction =
            interaction?.sender.username === username ? "right" : "left";
          const sender =
            interaction?.sender.username === username
              ? "You"
              : interaction.sender.username;
          const onClick =
            interaction.type === "announcement"
              ? undefined
              : () => onInteractionClick(interaction);
          const isFollowing = following.includes(interaction.sender.id);
          const isAtMaxFollowing = !isFollowing && following.length >= 5000;
          const previousInteraction = feed[index - 1];
          const currentDateKey = getUTCDateKey(interaction.createdAt);
          const showOlderPostsSeparator =
            currentDateKey < todayKey &&
            (index === 0 ||
              getUTCDateKey(previousInteraction.createdAt) >= todayKey);

          return (
            <React.Fragment
              key={
                interaction.id ??
                `${interaction.type}-${interaction.sender.id}-${interaction.createdAt}`
              }
            >
              {showOlderPostsSeparator && <OlderPostsSeparator />}
              <div
                className={classNames({
                  "pl-1": direction === "left" && interaction.type === "chat",
                  "pr-1": direction === "right" && interaction.type === "chat",
                })}
              >
                <InteractionBubble
                  direction={direction}
                  type={interaction.type}
                  onClick={onClick}
                >
                  <div className="text-xxs flex">
                    <div className="-ml-1 mr-1">
                      {interaction.sender.clothing ? (
                        <NPCIcon
                          parts={interaction.sender.clothing}
                          width={PIXEL_SCALE * 14}
                        />
                      ) : (
                        <img
                          id="silhouette"
                          src={silhouette}
                          className="w-3/5 absolute top-1.5 left-1.5"
                        />
                      )}
                    </div>
                    <div className="flex flex-col w-full gap-1">
                      <span className="flex items-center gap-1">
                        {interaction.type === "announcement" ? (
                          <img src={promote} />
                        ) : (
                          `${sender ?? ""} ${interaction.sender ? "- " : ""}`
                        )}
                        <RelativeTime createdAt={interaction.createdAt} />
                      </span>
                      <div className="flex justify-between items-center w-full">
                        <div
                          className="text-xs break-words w-full"
                          style={{
                            lineHeight: 1,
                          }}
                        >
                          {interaction.message}
                        </div>
                        {!!interaction.helpedThemToday && (
                          <HelpIconWithPopover
                            helpedThemToday={interaction.helpedThemToday}
                          />
                        )}
                        {!!interaction.cheeredThemToday && <CheerGivenIcon />}
                        {interaction.type === "gift" && (
                          <img
                            src={giftIcon}
                            className="w-5 h-5 mx-2.5"
                            alt=""
                          />
                        )}
                      </div>
                    </div>
                    {!isAtMaxFollowing && (
                      <div className="flex items-center justify-end flex-grow cursor-pointer">
                        {interaction.type === "follow" && !isFollowing && (
                          <Button
                            className="text-xs flex h-10 w-10 justify-center items-center"
                            onClick={(e) =>
                              handleFollowClick(e, interaction.sender.id)
                            }
                          >
                            <img
                              src={followIcon}
                              className="w-6 object-contain"
                            />
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </InteractionBubble>
              </div>
            </React.Fragment>
          );
        })}
      </div>
      {canPaginate && (
        <div
          ref={setRefs}
          id="loading-more"
          className="text-xs flex justify-center py-1 h-6"
        >
          {hasMore ? <Loading dotsOnly /> : t("playerModal.noMoreMessages")}
        </div>
      )}
    </div>
  );
};

const RelativeTime: React.FC<{ createdAt: number }> = ({ createdAt }) => {
  "use no memo";

  const now = useNow({ live: true });
  return <>{getRelativeTime(createdAt, now)}</>;
};
