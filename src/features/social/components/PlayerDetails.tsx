/* oxlint-disable @typescript-eslint/no-non-null-assertion */
import React, { useContext, useState } from "react";
import { Label } from "components/ui/Label";
import { ButtonPanel, InnerPanel, Panel } from "components/ui/Panel";

import vipIcon from "assets/icons/vip.webp";
import basicIsland from "assets/icons/islands/basic.webp";
import springIsland from "assets/icons/islands/spring.webp";
import desertIsland from "assets/icons/islands/desert.webp";
import volcanoIsland from "assets/icons/islands/volcano.webp";
import swampIsland from "assets/icons/islands/swamp.webp";
import spookyIsland from "assets/icons/islands/spooky.webp";
import crystalIsland from "assets/icons/islands/crystal.webp";
import galaxyIsland from "assets/icons/islands/galaxy.webp";
import marbleIsland from "assets/icons/islands/marble.webp";
import flowerIcon from "assets/icons/flower_token.webp";
import cheer from "assets/icons/cheer.webp";
import socialPointsIcon from "assets/icons/social_score.webp";
import followIcon from "assets/icons/follow.webp";
import unfollowIcon from "assets/icons/unfollow.webp";
import helpIcon from "assets/icons/help.webp";
import helpedIcon from "assets/icons/helped.webp";

import { NPCIcon } from "features/island/bumpkin/components/NPC";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { capitalize } from "lib/utils/capitalize";
import { isMobile } from "mobile-device-detect";
import { Button } from "components/ui/Button";
import { SUNNYSIDE } from "assets/sunnyside";
import { AddBuddyButton } from "./AddBuddyButton";
import { FollowerFeed } from "./FollowerFeed";
import type { InventoryItemName, IslandType } from "features/game/types/game";
import { getIslandName } from "features/game/types/game";
import { useTranslation } from "react-i18next";
import { Context } from "features/game/GameProvider";
import { useSelector } from "@xstate/react";
import type { MachineState } from "features/game/lib/gameMachine";
import { useLocation, useNavigate } from "react-router";
import { useVisiting } from "lib/utils/visitUtils";
import type { ActiveProjects, Player } from "../types/types";
import { useSocial } from "../hooks/useSocial";
import type { KeyedMutator } from "swr";
import { PlayerDetailsSkeleton } from "./skeletons/PlayerDetailsSkeleton";
import { FollowerFeedSkeleton } from "./skeletons/FollowerFeedSkeleton";
import { OnlineStatus } from "./OnlineStatus";
import { FollowsIndicator } from "./FollowsIndicator";
import { formatNumber } from "lib/utils/formatNumber";
import { FACTION_TO_EMBLEM } from "features/world/ui/factions/emblemTrading/EmblemsTrading";
import { ITEM_DETAILS } from "features/game/types/images";
import { ModalOverlay } from "components/ui/ModalOverlay";
import Decimal from "decimal.js-light";
import { useOnMachineTransition } from "lib/utils/hooks/useOnMachineTransition";
import { playActionSound } from "lib/utils/actionSounds";
import { getKeys } from "lib/object";
import { ProgressBar } from "components/ui/ProgressBar";
import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import type { BumpkinParts } from "lib/utils/tokenUriBuilder";
import { useVipAccess } from "lib/utils/hooks/useVipAccess";
import { HelpInfoPopover } from "./HelpInfoPopover";
import { CopySvg } from "components/ui/CopyField";
import { getAscensionDisplayText } from "features/game/lib/level";
import giftIcon from "assets/icons/gift.png";
import { getGiftDay, getNextGiftAt } from "features/game/types/playerGifts";
import { secondsToString } from "lib/utils/time";
import { ModalContext } from "features/game/components/modal/ModalProvider";
import { VIPAccess } from "features/game/components/VipAccess";
import { useNow } from "lib/utils/hooks/useNow";
import type { TranslationKeys } from "lib/i18n/dictionaries/types";
import { useGifts } from "../hooks/useGifts";
import { useSound } from "lib/utils/hooks/useSound";

const ISLAND_ICONS: Record<IslandType, string> = {
  basic: basicIsland,
  spring: springIsland,
  desert: desertIsland,
  volcano: volcanoIsland,
  swamp: swampIsland,
  spooky: spookyIsland,
  crystal: crystalIsland,
  galaxy: galaxyIsland,
  marble: marbleIsland,
};

type Props = {
  data?: Player;
  error?: Error;
  loggedInFarmId: number;
  playerLoading: boolean;
  playerValidating: boolean;
  followLoading: boolean;
  iAmFollowing: boolean;
  isFollowMutual: boolean;
  mutate: KeyedMutator<Player | undefined>;
  canGoBack?: boolean;
  onFollow: () => void;
  onFollowersClick: () => void;
  onGoBack?: () => void;
};

const _cheersAvailable = (state: MachineState) => {
  return (
    (state.context.visitorState ?? state.context.state).inventory["Cheer"] ??
    new Decimal(0)
  );
};
const _hasCheeredToday = (farmId: number) => (state: MachineState) => {
  const today = new Date().toISOString().split("T")[0];

  return (
    (state.context.visitorState ?? state.context.state).socialFarming
      .cheersGiven.date === today &&
    (
      state.context.visitorState ?? state.context.state
    ).socialFarming.cheersGiven.farms.includes(farmId)
  );
};

export const PlayerDetails: React.FC<Props> = ({
  data,
  error,
  playerLoading,
  followLoading,
  loggedInFarmId,
  iAmFollowing,
  isFollowMutual,
  mutate,
  onFollow,
  onFollowersClick,
  canGoBack,
  onGoBack,
}) => {
  const { gameService, setFromRoute } = useContext(Context);
  const button = useSound("button");
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { isVisiting, visitedFarmId } = useVisiting();
  const isVIP = useVipAccess({ game: gameService.getSnapshot().context.state });

  const player = data?.data;

  const cheersAvailable = useSelector(gameService, _cheersAvailable);
  const [showCheerModal, setShowCheerModal] = useState(false);
  const [showPopover, setShowPopover] = useState(false);
  const [showGiftModal, setShowGiftModal] = useState(false);
  /** A player without VIP tried to send a gift */
  const [giftVipRequired, setGiftVipRequired] = useState(false);
  const { openModal } = useContext(ModalContext);

  const gifts = useGifts();
  const now = useNow({ live: true, intervalMs: 60_000 });
  // A gift sent yesterday no longer counts once the UTC day turns
  const hasSentGiftToday =
    !!gifts.gifts?.sentToday &&
    getGiftDay(gifts.gifts.sentToday.sentAt) === getGiftDay(now);

  useOnMachineTransition(
    gameService,
    "cheeringFarm",
    "cheeringFarmSuccess",
    mutate,
  );

  const hasCheeredToday = useSelector(
    gameService,
    _hasCheeredToday(player?.id ?? 0),
  );

  useSocial({
    farmId: loggedInFarmId,
    callbacks: {
      onFollow: () => mutate(),
      onUnfollow: () => mutate(),
    },
  });

  // Show skeleton if data is loading or undefined
  if (playerLoading) {
    return (
      <div className="flex gap-1 w-full max-h-[400px]">
        <PlayerDetailsSkeleton />
        {!isMobile && <FollowerFeedSkeleton />}
      </div>
    );
  }

  if (error || !player || !player.id) {
    return (
      <InnerPanel className="flex gap-1 w-full max-h-[400px]">
        <div className="flex flex-col justify-center mr-2 mb-1 gap-2">
          <Label type="default" className="relative">
            {t("player.notFound")}
          </Label>
          <span className="text-xs p-1">
            {t("player.notFound.description")}
          </span>
        </div>
      </InnerPanel>
    );
  }

  const visitFarm = () => {
    if (!player) return;

    // Setting from route to navigate back to the correct page after visit
    if (!isVisiting) {
      setFromRoute(location.pathname);
    }

    gameService.send({ type: "VISIT", landId: player.id });
    navigate(`/visit/${player.id}`);
  };

  const cheerPlayer = () => {
    gameService.send({
      type: "farm.cheered",
      effect: {
        type: "farm.cheered",
        cheeredFarmId: player?.id,
        visitedFarmId: visitedFarmId,
      },
    });
    const sub = gameService.subscribe((s) => {
      if (s.matches("cheeringFarm") || s.matches("cheeringFarmVisiting"))
        return;
      sub.unsubscribe();
      if (
        s.matches("cheeringFarmSuccess") ||
        s.matches("cheeringFarmVisitingSuccess")
      )
        playActionSound("cheer");
    });
    setShowCheerModal(false);
  };

  const sendGift = async () => {
    if (!gifts.canSend) {
      playActionSound("refuse");
      setGiftVipRequired(true);
      return;
    }

    const sent = await gifts.send(player.id);
    if (sent) setShowGiftModal(false);
  };

  // Only mutual followers can be sent a gift
  const giftError: TranslationKeys | undefined = !isFollowMutual
    ? "gifts.error.notMutual"
    : gifts.error;
  const sentGiftTo = gifts.gifts?.sentToday?.to;
  const closeGiftModal = () => {
    setShowGiftModal(false);
    setGiftVipRequired(false);
  };

  const startDate = new Date(player?.farmCreatedAt ?? 0).toLocaleString(
    "en-US",
    {
      month: "short",
      year: "numeric",
    },
  );

  const isSelf = player?.id === loggedInFarmId;
  const hasCheersAvailable = cheersAvailable.gt(0);
  const displayName = player?.username ?? `#${player?.id}`;
  const inProgressProjects = getKeys(
    (player?.projects ?? {}) as ActiveProjects,
  ).sort((a, b) => {
    const projectA = player?.projects?.[a];
    const projectB = player?.projects?.[b];

    if (!projectA || !projectB) return 0;

    const projectAProgress =
      (projectA.receivedCheers / projectA.requiredCheers) * 100;
    const projectBProgress =
      (projectB.receivedCheers / projectB.requiredCheers) * 100;

    return projectBProgress - projectAProgress;
  });
  const isAtMaxFollowing = !iAmFollowing && player?.following?.length >= 5000;

  return (
    <div className="flex gap-1 w-full max-h-[400px]">
      <div className="flex flex-col flex-1 gap-1">
        <InnerPanel className="flex flex-col pb-1 px-1">
          <ModalOverlay
            show={showCheerModal}
            onBackdropClick={() => setShowCheerModal(false)}
          >
            <Panel>
              <div className="flex sm:flex-row flex-col space-y-1">
                <Label type="default" icon={cheer} className="ml-1">
                  {t("cheers.available", {
                    count: cheersAvailable.toNumber(),
                  })}
                </Label>
              </div>

              <div className="p-2 text-xs flex flex-col gap-2">
                <span>{t("cheers.confirm.description")}</span>
                <div className="flex items-center flex-wrap">
                  <div className="flex items-center mr-4">
                    <NPCIcon parts={player?.clothing as BumpkinParts} />
                    <div className="ml-1">
                      <p className="text-sm">{player?.username}</p>
                    </div>
                  </div>
                  <div>
                    <Label type="warning" icon={socialPointsIcon}>
                      {t("cheer.confirm.socialpoints")}
                    </Label>
                    {isVIP && (
                      <Label
                        type="warning"
                        className="mt-0.5"
                        icon={ITEM_DETAILS["Love Charm"].image}
                      >
                        {t("cheer.confirm.loveCharms")}
                      </Label>
                    )}
                  </div>
                </div>
                <span>{t("cheers.confirm", { username: displayName })}</span>
              </div>
              <div className="flex space-x-1">
                <Button onClick={() => setShowCheerModal(false)}>
                  {t("cancel")}
                </Button>
                <Button onClick={cheerPlayer} disabled={!hasCheersAvailable}>
                  {t("cheer")}
                </Button>
              </div>
            </Panel>
          </ModalOverlay>
          <ModalOverlay show={showGiftModal} onBackdropClick={closeGiftModal}>
            <Panel>
              <Label type="default" icon={giftIcon} className="ml-1">
                {t("gifts.send.title")}
              </Label>
              {/* One gift a day: who today's went to, and when the next one is */}
              {hasSentGiftToday && sentGiftTo !== undefined ? (
                <>
                  <div className="p-2 flex flex-col gap-1.5">
                    <Label type="success" icon={SUNNYSIDE.icons.confirm}>
                      {t("gifts.send.sent", {
                        name:
                          gifts.gifts?.profiles[sentGiftTo]?.username ??
                          (sentGiftTo === player.id
                            ? displayName
                            : `#${sentGiftTo}`),
                      })}
                    </Label>
                    <Label type="info" icon={SUNNYSIDE.icons.stopwatch}>
                      {t("gifts.send.nextIn", {
                        time: secondsToString(
                          (getNextGiftAt(now) - now) / 1000,
                          { length: "medium" },
                        ),
                      })}
                    </Label>
                  </div>
                  <Button onClick={closeGiftModal}>{t("close")}</Button>
                </>
              ) : (
                <>
                  <div className="p-2 text-xs flex flex-col gap-2">
                    <div className="flex items-center">
                      <NPCIcon parts={player?.clothing as BumpkinParts} />
                      <p className="text-sm ml-1">{displayName}</p>
                    </div>
                    <span>
                      {t("gifts.send.confirm", { name: displayName })}
                    </span>
                    {giftError && <Label type="danger">{t(giftError)}</Label>}
                    {giftVipRequired && (
                      <VIPAccess
                        isVIP={false}
                        onUpgrade={() => {
                          closeGiftModal();
                          openModal("BUY_BANNER");
                        }}
                      />
                    )}
                  </div>
                  <div className="flex space-x-1">
                    <Button onClick={closeGiftModal}>{t("cancel")}</Button>
                    <Button
                      onClick={sendGift}
                      disabled={
                        gifts.pending || !isFollowMutual || giftVipRequired
                      }
                    >
                      {gifts.pending ? t("sending") : t("gifts.send.button")}
                    </Button>
                  </div>
                </>
              )}
            </Panel>
          </ModalOverlay>
          <div className="flex justify-between">
            <div className="flex items-center relative">
              <div className="flex items-center flex-wrap gap-1">
                {canGoBack && (
                  <div
                    className="flex items-center justify-center w-6 h-6 mr-2 cursor-pointer hover:bg-brown-200 active:bg-brown-300 rounded-sm transition-colors"
                    onClick={() => {
                      button.play();
                      onGoBack?.();
                    }}
                  >
                    <img
                      src={SUNNYSIDE.icons.arrow_left}
                      className="w-6"
                      alt="Back"
                    />
                  </div>
                )}
                <div className="flex items-center mr-2 mb-1">
                  <Label type="default" className="relative">
                    {player?.username}
                    <div className="absolute -top-2 -right-2 z-10">
                      {player?.id && (
                        <OnlineStatus
                          lastUpdatedAt={player?.lastUpdatedAt ?? 0}
                        />
                      )}
                    </div>
                  </Label>
                  {player?.isVip && <img src={vipIcon} className="w-5 ml-2" />}
                </div>
                <Label type="chill" className="ml-0.5" icon={socialPointsIcon}>
                  {player?.socialPoints === 1
                    ? t("socialPoint")
                    : t("socialPoints", { points: player?.socialPoints })}
                </Label>
              </div>
            </div>
            {!isSelf && (
              <div className="flex gap-1 mr-1 -mb-2 mt-1">
                {/* Still pressable once today's is sent: the modal says to whom */}
                <Button
                  className="flex w-fit h-9 justify-between items-center gap-1"
                  onClick={() => {
                    gifts.clearError();
                    setShowGiftModal(true);
                  }}
                >
                  <div className="flex items-center px-1">
                    <img
                      src={giftIcon}
                      className={`flex justify-center items-center w-4 h-4 object-contain ${hasSentGiftToday ? "opacity-50" : ""}`}
                      alt={t("gifts.send.title")}
                    />
                  </div>
                </Button>
                <Button
                  className="flex w-fit h-9 justify-between items-center gap-1"
                  onClick={() => setShowCheerModal(true)}
                  disabled={hasCheeredToday}
                >
                  <div className="flex items-center px-1">
                    <img
                      src={cheer}
                      className="flex justify-center items-center w-4 h-4"
                    />
                  </div>
                </Button>
              </div>
            )}
          </div>
          <div className="flex ">
            <div className="relative">
              <NPCIcon
                parts={player?.clothing ?? {}}
                width={PIXEL_SCALE * 14}
              />
            </div>
            <div className="flex flex-col gap-1 text-xs mt-1 ml-2 flex-1 mb-1">
              <div className="flex items-center">
                {`${getAscensionDisplayText({
                  ascension: player,
                  length: "full",
                })}${player?.faction ? ` - ${capitalize(player?.faction)}` : ""}`}
                {player?.faction && (
                  <img
                    src={ITEM_DETAILS[FACTION_TO_EMBLEM[player.faction]].image}
                    className="w-5 ml-1"
                  />
                )}
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span>{`#${player?.id}`}</span>
                  <span
                    className="cursor-pointer scale-[1.5]"
                    onPointerDown={() => {
                      navigator.clipboard.writeText(`${player?.id}`);
                    }}
                  >
                    <CopySvg height={10} />
                  </span>
                </div>
                <span>{t("playerModal.since", { date: startDate })}</span>
              </div>
            </div>
          </div>
        </InnerPanel>
        <InnerPanel className="flex flex-col w-full pb-1">
          <div className="p-1 flex items-center">
            <div className="w-10">
              <img
                src={ISLAND_ICONS[player?.island ?? "basic"]}
                className="w-full"
              />
            </div>
            <div className="flex pb-1 flex-col justify-center gap-1 text-xs mt-1 ml-2 flex-1">
              <div>{player?.island ? getIslandName(player.island) : ""}</div>
              <div className="flex items-center">
                <span>
                  {t("playerModal.marketValue", {
                    value: formatNumber(
                      player?.marketValue ?? 0,
                    ).toLocaleString(),
                  })}
                </span>
                <img src={flowerIcon} className="w-4 h-4 ml-1 mt-0.5" />
              </div>
            </div>
            <Button
              className="flex w-fit h-9 justify-between items-center gap-1 -mt-2.5 align-top"
              disabled={isSelf}
              onClick={visitFarm}
            >
              <div className="flex items-center px-1">
                <img
                  src={SUNNYSIDE.icons.search}
                  className="flex justify-center items-center w-4 h-4"
                />
              </div>
            </Button>
          </div>
        </InnerPanel>

        <InnerPanel className="relative flex flex-col items-center w-full">
          <div className="flex flex-col gap-1 px-1 w-full ml-1 pt-0">
            {isAtMaxFollowing && (
              <Label type="danger" className="-ml-1 -mb-2">
                {t("playerModal.maxFollowing")}
              </Label>
            )}
            <div className="flex items-center justify-between relative">
              <FollowsIndicator
                count={data?.data?.followedBy?.length ?? 0}
                onClick={onFollowersClick}
                type="followers"
              />
              <Button
                className="flex w-fit h-9 justify-between items-center gap-1 mt-1 mr-0.5"
                disabled={
                  playerLoading ||
                  followLoading ||
                  !!error ||
                  isSelf ||
                  isAtMaxFollowing
                }
                onClick={onFollow}
              >
                <div className="flex items-center px-1">
                  <img
                    src={iAmFollowing ? unfollowIcon : followIcon}
                    className="w-5 mr-1 pt-0.5 object-contain"
                  />
                  <span className="text-xs">
                    {followLoading
                      ? `...`
                      : iAmFollowing
                        ? `Unfollow`
                        : `Follow`}
                  </span>
                </div>
              </Button>
            </div>
          </div>
          {!isSelf && <AddBuddyButton farmId={player.id} />}
          {!isSelf && (
            <div className="flex flex-col gap-1 p-1 mb-1 w-full">
              <div className="text-xs cursor-pointer">
                {player?.youHelpedThemCount === 1
                  ? t("playerModal.youHelpedThemCount.singular", {
                      count: player?.youHelpedThemCount,
                    })
                  : t("playerModal.youHelpedThemCount.plural", {
                      count: player?.youHelpedThemCount,
                    })}
              </div>
              <div className="text-xs cursor-pointer">
                {player?.theyHelpedYouCount === 1
                  ? t("playerModal.theyHelpedYouCount.singular", {
                      count: player?.theyHelpedYouCount,
                    })
                  : t("playerModal.theyHelpedYouCount.plural", {
                      count: player?.theyHelpedYouCount,
                    })}
              </div>
            </div>
          )}
          <div className="flex w-full justify-between px-1 gap-1 mb-1">
            {(player.helpedThemToday || player.helpedYouToday) && (
              <div
                className="flex items-center gap-1 relative cursor-pointer overflow-visible"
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
              >
                {player.helpedThemToday && (
                  <img src={helpIcon} className="w-5 h-5" />
                )}
                {player.helpedYouToday && (
                  <img src={helpedIcon} className="w-5 h-5" />
                )}
                <HelpInfoPopover
                  className="absolute left-5 -top-10 z-20 w-max"
                  showPopover={showPopover}
                  onHide={() => setShowPopover(false)}
                  helpedThemToday={player.helpedThemToday}
                  helpedYouToday={player.helpedYouToday}
                />
              </div>
            )}
            {player.helpStreak > 0 && (
              <div className="flex">
                <Label
                  type="vibrant"
                  className="ml-2"
                  icon={SUNNYSIDE.icons.heart}
                >
                  {t("friendStreak", { days: player.helpStreak })}
                </Label>
              </div>
            )}
          </div>
        </InnerPanel>

        <InnerPanel className="flex flex-1 flex-col gap-1 max-h-[121px] overflow-y-auto scrollable">
          <Label type="default">{t("playerModal.projectsInProgress")}</Label>
          <div className="flex gap-2 flex-wrap py-1">
            {inProgressProjects.length > 0 ? (
              inProgressProjects.map((monumentName, index) => {
                const { receivedCheers, requiredCheers } = player?.projects?.[
                  monumentName
                ] ?? {
                  receivedCheers: 0,
                  requiredCheers: 0,
                };

                return (
                  <div
                    key={`${monumentName}-${index}`}
                    className="mb-4 relative"
                  >
                    <Popover>
                      <PopoverButton as="div" className="cursor-pointer">
                        <ButtonPanel className="flex flex-col">
                          <img
                            src={
                              ITEM_DETAILS[monumentName as InventoryItemName]
                                .image
                            }
                            className="w-7 h-7 object-contain"
                          />
                        </ButtonPanel>
                      </PopoverButton>
                      <PopoverPanel
                        anchor={{ to: "right start", gap: 1, offset: 5 }}
                        className="flex pointer-events-none"
                      >
                        <InnerPanel className="flex flex-col gap-1 p-1">
                          <span className="text-xxs">{monumentName}</span>
                          <div className="flex items-center gap-1">
                            <img
                              src={cheer}
                              className="w-4 h-4 object-contain"
                            />
                            <span className="text-xxs">
                              {`${receivedCheers}/${requiredCheers}`}
                            </span>
                          </div>
                        </InnerPanel>
                      </PopoverPanel>
                    </Popover>
                    <ProgressBar
                      percentage={(receivedCheers / requiredCheers) * 100}
                      type="progress"
                      formatLength="short"
                      className="absolute bottom-0 w-full left-[5px]"
                    />
                  </div>
                );
              })
            ) : (
              <div className="text-xs ml-1">
                {t("playerModal.noProjectsInProgress")}
              </div>
            )}
          </div>
        </InnerPanel>
      </div>
      {!isMobile && player && !isSelf && (
        <FollowerFeed
          loggedInFarmId={loggedInFarmId}
          playerId={player.id}
          playerClothing={player.clothing}
          playerUsername={player.username}
          playerLoading={playerLoading}
          chatDisabled={!isFollowMutual}
        />
      )}
    </div>
  );
};
