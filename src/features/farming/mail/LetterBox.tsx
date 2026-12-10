import React, {
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { Modal } from "components/ui/Modal";

import { PIXEL_SCALE } from "features/game/lib/constants";
import mailboxImg from "assets/decorations/mailbox.png";
import newsIcon from "assets/icons/chapter_icon_2.webp";
import speakerIcon from "assets/icons/speaker.webp";

import classNames from "classnames";

import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { InnerPanel, OuterPanel } from "components/ui/Panel";
import { Context } from "features/game/GameProvider";
import type { MachineState } from "features/game/lib/gameMachine";
import { useSelector } from "@xstate/react";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import giftIcon from "assets/icons/gift.png";
import { DiscordNews } from "./components/DiscordNews";
import { DailyRewardClaim } from "features/game/components/DailyReward";
import { CommunityFeed } from "./components/CommunityFeed";
import { AddPostForm } from "./components/AddPostForm";
import { PostOnXPanel } from "./components/PostOnXPanel";
import { RoadmapWidget } from "./components/RoadmapWidget";
import { YearInReviewWidget } from "features/yearInReview/components/YearInReviewWidget";
import { useAuth } from "features/auth/lib/Provider";
import { useBoostClaim } from "./lib/useBoostClaim";
import {
  DISCORD_NEWS_STORAGE_EVENT,
  getDiscordNewsLatestAt,
  getDiscordNewsReadAt,
  preloadDiscordNews,
} from "./actions/discordNews";

const _isVisiting = (state: MachineState) => state.matches("visiting");

/**
 * Fetches the Discord news cache on farm load (own farm only), so the mailbox
 * unread alert shows without opening the letterbox first.
 */
export const useDiscordNewsPreload = () => {
  const { gameService } = useContext(Context);
  const { authState } = useAuth();
  const isVisiting = useSelector(gameService, _isVisiting);

  useEffect(() => {
    if (isVisiting) return;

    const token = authState.context.user.rawToken as string | undefined;
    if (!token) return;

    // Cache + timestamps are written to localStorage; UI reacts via useSyncExternalStore.
    preloadDiscordNews({ token });
  }, [authState.context.user.rawToken, isVisiting]);
};

/** Renders nothing; preloads the Discord news for hosts without the mailbox art. */
export const DiscordNewsPreloader: React.FC = () => {
  useDiscordNewsPreload();
  return null;
};

/**
 * News-alert state shared by the mailbox art and the modal tabs. Read-only:
 * the fetch happens once per farm, in LetterBox or DiscordNewsPreloader.
 */
export const useDiscordNewsAlert = () => {
  const { gameService } = useContext(Context);

  const isVisiting = useSelector(gameService, _isVisiting);

  const discordNewsSubscribe = (onStoreChange: () => void) => {
    if (typeof window === "undefined") return () => {};

    window.addEventListener("storage", onStoreChange);
    window.addEventListener(DISCORD_NEWS_STORAGE_EVENT, onStoreChange);

    return () => {
      window.removeEventListener("storage", onStoreChange);
      window.removeEventListener(DISCORD_NEWS_STORAGE_EVENT, onStoreChange);
    };
  };

  const discordNewsLatestAt = useSyncExternalStore(
    discordNewsSubscribe,
    () => {
      if (typeof window === "undefined") return null;
      return getDiscordNewsLatestAt();
    },
    () => null,
  );

  const discordNewsReadAt = useSyncExternalStore(
    discordNewsSubscribe,
    () => {
      if (typeof window === "undefined") return null;
      return getDiscordNewsReadAt();
    },
    () => null,
  );

  const hasUnreadDiscordUpdate = !!(
    discordNewsLatestAt &&
    (!discordNewsReadAt || discordNewsLatestAt > discordNewsReadAt)
  );

  return hasUnreadDiscordUpdate && !isVisiting;
};

/**
 * The mailbox modal stack (news / daily gift / community), extracted so the
 * Phaser farm can host it without the DOM art wrapper.
 */
export const LetterBoxModals: React.FC<{
  isOpen: boolean;
  onClose: () => void;
}> = ({ isOpen, onClose }) => {
  const boostClaim = useBoostClaim();
  const [tab, setTab] = useState<"news" | "dailyGift" | "community">("news");
  const [showAddPost, setShowAddPost] = useState(false);
  // Bumped after a post is showcased to remount the feed so the new post loads.
  const [feedKey, setFeedKey] = useState(0);
  const { t } = useAppTranslation();
  const shouldShowNewsAlert = useDiscordNewsAlert();
  const close = onClose;

  return (
    <>
      <Modal show={isOpen} onHide={close} size="lg">
        <CloseButtonPanel
          onClose={close}
          tabs={[
            {
              icon: newsIcon,
              name: t("news.title"),
              alert: shouldShowNewsAlert,
              unread: shouldShowNewsAlert,
              id: "news",
            },
            {
              icon: giftIcon,
              name: t("mailbox.dailyGift"),
              id: "dailyGift",
            },
            {
              icon: speakerIcon,
              name: t("mailbox.community"),
              id: "community" as const,
            },
          ]}
          currentTab={tab}
          setCurrentTab={setTab}
          container={OuterPanel}
        >
          {tab === "news" && (
            <InnerPanel>
              <DiscordNews />
            </InnerPanel>
          )}
          {tab === "dailyGift" && (
            <InnerPanel>
              <DailyRewardClaim />
            </InnerPanel>
          )}
          {tab === "community" && (
            <CommunityFeed
              key={feedKey}
              onAddPost={() => setShowAddPost(true)}
              onRemoved={() => setFeedKey((key) => key + 1)}
              boostClaim={boostClaim}
            />
          )}
        </CloseButtonPanel>
        {tab === "news" && <YearInReviewWidget onOpen={close} />}
        {tab === "news" && <RoadmapWidget />}
        {tab === "community" && <PostOnXPanel onClose={close} />}
      </Modal>
      <AddPostForm
        key={feedKey}
        show={showAddPost}
        onClose={() => setShowAddPost(false)}
        onSuccess={() => {
          setShowAddPost(false);
          // Remount the feed (and this form) so the newly showcased post
          // loads into the list and the form input resets.
          setFeedKey((key) => key + 1);
        }}
      />
    </>
  );
};

export const LetterBox: React.FC = () => {
  const { showAnimations } = useContext(Context);
  const [isOpen, setIsOpen] = useState(false);
  useDiscordNewsPreload();
  const shouldShowNewsAlert = useDiscordNewsAlert();

  return (
    <>
      <div
        className="absolute cursor-pointer hover:img-highlight group"
        id="letterbox"
        onClick={() => setIsOpen(true)}
        style={{
          width: `${PIXEL_SCALE * 16}px`,
          height: `${PIXEL_SCALE * 16}px`,
        }}
      >
        {shouldShowNewsAlert && (
          <img
            src={newsIcon}
            className={
              "absolute z-20 cursor-pointer group-hover:img-highlight" +
              (showAnimations ? " animate-pulsate" : "")
            }
            style={{
              width: `${PIXEL_SCALE * 13}px`,
              top: `${PIXEL_SCALE * -13}px`,
              left: `${PIXEL_SCALE * 1.8}px`,
            }}
          />
        )}

        <img
          src={mailboxImg}
          className={classNames("absolute pointer-events-none")}
          style={{
            width: `${PIXEL_SCALE * 8}px`,
            top: `${PIXEL_SCALE * 0}px`,
            left: `${PIXEL_SCALE * 4}px`,
          }}
        />
      </div>
      <LetterBoxModals isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </>
  );
};
