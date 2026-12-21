import React, { useContext, useEffect, useState } from "react";
import { useSelector } from "@xstate/react";
import Decimal from "decimal.js-light";

import { SUNNYSIDE } from "assets/sunnyside";
import mapIcon from "assets/icons/map.webp";
import { Box } from "components/ui/Box";
import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { InnerPanel, OuterPanel, Panel } from "components/ui/Panel";
import { RequirementLabel } from "components/ui/RequirementsLabel";
import { Loading } from "features/auth/components";
import { Context } from "features/game/GameProvider";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import type { MachineState } from "features/game/lib/gameMachine";
import { ARCHIVE_LOCATION } from "features/game/events/landExpansion/archiveFishing";
import {
  ARCHIVE_PLACEHOLDERS,
  MAP_PIECES_REQUIRED,
  getArchiveFish,
  getArchiveSeasonEnd,
  getArchiveMapTriggers,
  getArchivedMarvels,
  getAvailableMarvels,
  getReadyMarvel,
  getRemainingArchiveCasts,
  getSeasonMarvels,
} from "features/game/types/archive";
import {
  ARCHIVE_EVENTS,
  getActiveArchiveEvents,
} from "features/game/types/archiveEvents";
import type { FishName, MarineMarvelName } from "features/game/types/fishing";
import type { GameState } from "features/game/types/game";
import {
  ITEM_DETAILS,
  getTranslatedItemName,
} from "features/game/types/images";
import { SEASON_ICONS } from "features/island/buildings/components/building/market/SeasonalSeeds";
import { FishCaught } from "features/island/fisherman/FishCaught";
import { FishermanPuzzle } from "features/island/fisherman/FishingPuzzle";
import { MarvelHunt } from "features/island/fisherman/MarvelHunt";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { getKeys } from "lib/object";
import { NPC_WEARABLES } from "lib/npcs";
import { useNow } from "lib/utils/hooks/useNow";
import { secondsTillReset } from "lib/utils/time";
import { EventHeader } from "./EventHeader";
import { RefreshLabel } from "./RefreshLabel";
import { resolveOfflineCast } from "./lib/offlineArchive";

const BITE_DELAY_MS = 1500;

type Tab = "available" | "season" | "other";

const _state = (state: MachineState) => state.context.state;

const MarvelRow: React.FC<{
  marvel: MarineMarvelName;
  state: GameState;
  /** The fish that find its map pieces. */
  fish: FishName[];
}> = ({ marvel, state, fish }) => {
  const { t } = useAppTranslation();
  const isCaught = !!state.farmActivity[`${marvel} Caught`];

  return (
    <div className="flex items-center">
      <Box
        hideCount
        image={isCaught ? ITEM_DETAILS[marvel].image : mapIcon}
        secondaryImage={isCaught ? undefined : ITEM_DETAILS[marvel].image}
      />
      <div className="ml-1 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <p className="text-sm">{getTranslatedItemName(marvel)}</p>
          <Label type={isCaught ? "success" : "default"}>
            {isCaught
              ? t("archive.fishing.caught")
              : t("archive.fishing.pieces", {
                  count: state.farmActivity[`${marvel} Map Piece Found`] ?? 0,
                  total: MAP_PIECES_REQUIRED,
                })}
          </Label>
        </div>
        {!isCaught && (
          <p className="text-xxs">
            {t("archive.fishing.foundWith", {
              fish: fish.map(getTranslatedItemName).join(", "),
            })}
          </p>
        )}
      </div>
    </div>
  );
};

/** Marvels that can't be found today, kept small so a season fits on screen. */
const MarvelList: React.FC<{
  marvels: MarineMarvelName[];
  state: GameState;
}> = ({ marvels, state }) => {
  const { t } = useAppTranslation();

  return (
    <div className="grid grid-cols-2 gap-x-1 gap-y-2 p-1">
      {marvels.map((marvel) => (
        <div key={marvel} className="flex items-center">
          <img
            src={ITEM_DETAILS[marvel].image}
            alt={getTranslatedItemName(marvel)}
            className="w-8 h-8 object-contain mr-2 shrink-0"
          />
          <div>
            <p className="text-xs">{getTranslatedItemName(marvel)}</p>
            <p className="text-xxs">
              {state.farmActivity[`${marvel} Caught`]
                ? t("archive.fishing.caught")
                : t("archive.fishing.pieces", {
                    count: state.farmActivity[`${marvel} Map Piece Found`] ?? 0,
                    total: MAP_PIECES_REQUIRED,
                  })}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
};

/** Wade's window: the Marvel Archive. */
export const ArchiveFishing: React.FC<{ onClose: () => void }> = ({
  onClose,
}) => {
  const { gameService } = useContext(Context);
  const state = useSelector(gameService, _state);
  const { t } = useAppTranslation();
  const now = useNow({ live: true });
  const [tab, setTab] = useState<Tab>("available");
  /** The cast whose map puzzle was won, so its catch can be shown. */
  const [solvedCast, setSolvedCast] = useState<number>();

  const wharf = state.archive?.fishing.wharf ?? {};
  const isWaiting = !!wharf.castedAt && !wharf.caught;

  // Art mode has no server to say what was caught [offlineArchive.ts]
  useEffect(() => {
    if (!isWaiting) return;

    const timeout = setTimeout(() => {
      const game = gameService.getSnapshot().context.state;
      gameService.send({
        type: "UPDATE",
        state: resolveOfflineCast(
          game,
          game.archive?.fishing.wharf.castedAt ?? 0,
        ),
      });
    }, BITE_DELAY_MS);

    return () => clearTimeout(timeout);
  }, [isWaiting, gameService]);

  const marvels = getArchivedMarvels(now);
  const readyMarvel = getReadyMarvel({ game: state, marvels });

  if (wharf.caught && wharf.maps && solvedCast !== wharf.castedAt) {
    return (
      <Panel>
        <FishermanPuzzle
          maps={wharf.maps}
          castedAt={wharf.castedAt}
          onCatch={() => setSolvedCast(wharf.castedAt)}
          onMiss={() =>
            gameService.send({
              type: "map.missed",
              location: ARCHIVE_LOCATION,
            })
          }
          onRetry={() =>
            gameService.send({
              type: "fish.retried",
              location: ARCHIVE_LOCATION,
            })
          }
        />
      </Panel>
    );
  }

  if (wharf.caught) {
    const reel = () =>
      gameService.send({ type: "rod.reeled", location: ARCHIVE_LOCATION });

    return (
      <CloseButtonPanel onClose={reel}>
        <FishCaught
          caught={wharf.caught}
          maps={wharf.maps ?? {}}
          farmActivity={state.farmActivity}
          difficultCatch={[]}
          onClaim={reel}
          state={state}
        />
      </CloseButtonPanel>
    );
  }

  if (readyMarvel) {
    return <MarvelHunt onClose={onClose} marvel={readyMarvel} />;
  }

  const casts = getRemainingArchiveCasts(state, now);
  const rods = state.inventory.Rod ?? new Decimal(0);
  const lures = state.inventory["Fishing Lure"] ?? new Decimal(0);
  const { season } = state.season;
  const triggers = getArchiveMapTriggers({ game: state, now });
  const getFish = (marvel: MarineMarvelName) =>
    getKeys(triggers).filter((name) =>
      triggers[name]?.some((trigger) => trigger.marvel === marvel),
    );
  const events = getActiveArchiveEvents({ game: state, now });
  const eventMarvels = events.flatMap(({ name }) =>
    getKeys(ARCHIVE_EVENTS[name].marvels),
  );
  // An event fish is already listed under its event
  const available = getAvailableMarvels({ season, now }).filter(
    (name) => !eventMarvels.includes(name),
  );
  const thisSeason = getSeasonMarvels({ season, now });
  const otherSeasons = marvels.filter((name) => !thisSeason.includes(name));

  return (
    <CloseButtonPanel<Tab>
      onClose={onClose}
      bumpkinParts={NPC_WEARABLES.wade}
      container={OuterPanel}
      currentTab={tab}
      setCurrentTab={setTab}
      tabs={[
        {
          id: "available",
          icon: SUNNYSIDE.icons.fish,
          name: t("archive.fishing.tab.available"),
        },
        {
          id: "season",
          icon: SEASON_ICONS[season],
          name: t("archive.fishing.tab.season"),
        },
        {
          id: "other",
          icon: mapIcon,
          name: t("archive.fishing.tab.other"),
        },
      ]}
    >
      {tab === "season" && (
        <InnerPanel className="max-h-[480px] overflow-y-auto scrollable">
          <div className="flex flex-wrap items-center justify-between gap-1 p-1">
            <Label type="default">{t("archive.fishing.thisSeason")}</Label>
            <RefreshLabel
              seconds={(getArchiveSeasonEnd(state, now) - now) / 1000}
            />
          </div>
          <p className="text-xs px-1">{t("archive.fishing.rotation")}</p>
          <MarvelList marvels={thisSeason} state={state} />
        </InnerPanel>
      )}
      {tab === "other" && (
        <InnerPanel className="max-h-[480px] overflow-y-auto scrollable">
          <div className="p-1">
            <Label type="default">{t("archive.fishing.otherSeasons")}</Label>
          </div>
          <MarvelList marvels={otherSeasons} state={state} />
        </InnerPanel>
      )}
      {tab === "available" && (
        <>
          <InnerPanel className="mb-1">
            <div className="p-1">
              <p className="text-xs mb-2">{t("archive.fishing.description")}</p>
              {events.map((event) => (
                <div key={event.name} className="mb-1">
                  <EventHeader event={event} now={now} />
                  {getKeys(ARCHIVE_EVENTS[event.name].marvels).map((marvel) => (
                    <MarvelRow
                      key={marvel}
                      marvel={marvel}
                      state={state}
                      fish={getFish(marvel)}
                    />
                  ))}
                </div>
              ))}
              <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
                <Label type="default">{t("archive.fishing.available")}</Label>
                <RefreshLabel seconds={secondsTillReset(now)} />
              </div>
              {available.map((marvel) => (
                <MarvelRow
                  key={marvel}
                  marvel={marvel}
                  state={state}
                  fish={getFish(marvel)}
                />
              ))}
              <Label type="default" className="my-1">
                {t("archive.fishing.fishThisSeason")}
              </Label>
              <div className="flex flex-wrap gap-x-3 gap-y-1 ml-1">
                {getArchiveFish(season).map((name) => (
                  <div key={name} className="flex items-center gap-1">
                    <img
                      src={ITEM_DETAILS[name].image}
                      alt={getTranslatedItemName(name)}
                      className="w-5 h-5 object-contain"
                    />
                    <span className="text-xxs">
                      {getTranslatedItemName(name)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </InnerPanel>

          <InnerPanel className="mb-1">
            <div className="p-1">
              <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
                <Label type={casts > 0 ? "default" : "danger"}>
                  {t("archive.fishing.casts", { count: casts })}
                </Label>
                <RefreshLabel seconds={secondsTillReset(now)} />
                <div className="flex items-center gap-1">
                  <span className="text-xs">
                    {t("archive.fishing.catchPay")}
                  </span>
                  <RequirementLabel
                    type="sellForItem"
                    item="Archive Ticket"
                    requirement={ARCHIVE_PLACEHOLDERS.TICKETS_PER_CATCH}
                  />
                </div>
              </div>
              {isWaiting ? (
                <Loading text={t("archive.fishing.waiting")} />
              ) : (
                <div className="flex flex-wrap gap-2">
                  <RequirementLabel
                    type="item"
                    item="Rod"
                    balance={rods}
                    requirement={new Decimal(1)}
                  />
                  <RequirementLabel
                    type="item"
                    item="Fishing Lure"
                    balance={lures}
                    requirement={new Decimal(1)}
                  />
                </div>
              )}
              {casts <= 0 && !isWaiting && (
                <p className="text-xs mt-1">{t("archive.fishing.noCasts")}</p>
              )}
            </div>
          </InnerPanel>

          <Button
            disabled={isWaiting || casts <= 0 || rods.lt(1) || lures.lt(1)}
            onClick={() =>
              gameService.send({
                type: "rod.casted",
                bait: "Fishing Lure",
                location: ARCHIVE_LOCATION,
              })
            }
          >
            {t("archive.fishing.cast")}
          </Button>
        </>
      )}
    </CloseButtonPanel>
  );
};
