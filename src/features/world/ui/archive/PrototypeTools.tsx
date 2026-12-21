import React, { useContext, useState } from "react";
import Decimal from "decimal.js-light";

import { Button } from "components/ui/Button";
import { DropdownPanel } from "components/ui/DropdownPanel";
import { Label } from "components/ui/Label";
import { InnerPanel } from "components/ui/Panel";
import { Context } from "features/game/GameProvider";
import { registerCodexItems } from "features/game/lib/codexRegistration";
import {
  COLLECTION_SECTIONS,
  getCodexSectionItems,
  getFarmBuffEntries,
  type CollectionSection,
} from "features/game/types/codexSections";
import {
  ARCHIVE_MARVELS,
  REPLICAS,
  getArchiveOrders,
  makeArchive,
} from "features/game/types/archive";
import {
  ARCHIVE_EVENTS,
  getActiveArchiveEvents,
  type ArchiveEventName,
  type ArchiveEventRun,
} from "features/game/types/archiveEvents";
import { CRUSTACEANS } from "features/game/types/crustaceans";
import { FISH } from "features/game/types/fishing";
import { FLOWERS } from "features/game/types/flowers";
import { ITEM_DETAILS } from "features/game/types/images";
import type {
  GameState,
  Inventory,
  InventoryItemName,
  TemperateSeasonName,
} from "features/game/types/game";
import { getKeys } from "lib/object";
import { useNow } from "lib/utils/hooks/useNow";
import { EventHeader } from "./EventHeader";
import { findMapOnNextCast } from "./lib/offlineArchive";

const SEASONS: TemperateSeasonName[] = ["spring", "summer", "autumn", "winter"];

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

const DURATIONS: Record<string, number> = {
  "1 minute": MINUTE_MS,
  "1 hour": 60 * MINUTE_MS,
  "1 day": DAY_MS,
  "3 days": 3 * DAY_MS,
  "1 week": 7 * DAY_MS,
  "2 weeks": 14 * DAY_MS,
};

const SELLABLE: InventoryItemName[] = [
  ...getKeys(REPLICAS),
  ...COLLECTION_SECTIONS.flatMap(
    (section) => getCodexSectionItems(section).collectibles,
  ),
];

/**
 * Art-mode shortcuts for trying the Archive prototype. Never shipped, so the
 * copy stays out of the dictionary. Delete with the prototype.
 */
export const PrototypeTools: React.FC<{ state: GameState }> = ({ state }) => {
  const { gameService } = useContext(Context);
  const now = useNow({ live: true });
  const [message, setMessage] = useState("");
  const [eventName, setEventName] = useState<ArchiveEventName>("Christmas");
  const [section, setSection] = useState<CollectionSection>("Great Bloom");
  const [duration, setDuration] = useState("1 minute");

  const update = (text: string, changes: Partial<GameState>) => {
    // As if every change had gone through an event
    const before = registerCodexItems(state, now);
    gameService.send({
      type: "UPDATE",
      state: registerCodexItems({ ...before, ...changes }, now),
    });
    setMessage(text);
  };

  const add = (items: Partial<Record<InventoryItemName, number>>): Inventory =>
    getKeys(items).reduce<Inventory>(
      (inventory, name) => ({
        ...inventory,
        [name]: (inventory[name] ?? new Decimal(0)).add(items[name] ?? 0),
      }),
      state.inventory,
    );

  const completeSections = (sections: CollectionSection[]) => ({
    ...state.codex,
    registered: {
      ...state.codex?.registered,
      ...Object.fromEntries(
        sections
          .map(getCodexSectionItems)
          .flatMap(({ collectibles, wearables }) => [
            ...collectibles,
            ...wearables,
          ])
          .map((name) => [name, now]),
      ),
    },
  });

  const archive = state.archive ?? makeArchive();
  const events = getActiveArchiveEvents({ game: state, now });

  const setEvents = (text: string, testEvents: ArchiveEventRun[]) =>
    update(text, { archive: { ...archive, testEvents } });

  const held = SELLABLE.filter((name) => state.inventory[name]?.gt(0));
  const nextSeason =
    SEASONS[(SEASONS.indexOf(state.season.season) + 1) % SEASONS.length];

  return (
    <InnerPanel>
      <div className="p-1 flex flex-col gap-1">
        <p className="text-xs">
          {`Art mode only. Season: ${state.season.season}.`}
        </p>
        {message && <Label type="success">{message}</Label>}
        <Label type="default">{`Developers only: limited-time events`}</Label>
        <div className="flex flex-col gap-1">
          <DropdownPanel<ArchiveEventName>
            value={eventName}
            onChange={setEventName}
            options={getKeys(ARCHIVE_EVENTS).map((name) => ({
              value: name,
              icon: ITEM_DETAILS[ARCHIVE_EVENTS[name].icon].image,
            }))}
          />
          <DropdownPanel
            value={duration}
            onChange={setDuration}
            options={getKeys(DURATIONS).map((value) => ({ value }))}
          />
        </div>
        <Button
          onClick={() =>
            setEvents(`${eventName} is on for ${duration}`, [
              // Starting an event again restarts its timer
              ...events.filter(({ name }) => name !== eventName),
              {
                name: eventName,
                startsAt: now,
                endsAt: now + DURATIONS[duration],
              },
            ])
          }
        >
          {`Start event`}
        </Button>
        {events.length > 0 && (
          <>
            {events.map((event) => (
              <EventHeader key={event.name} event={event} now={now} />
            ))}
            <Button onClick={() => setEvents("Every event ended", [])}>
              {`End every event now`}
            </Button>
          </>
        )}
        <Label type="default">{`Codex section rewards`}</Label>
        <DropdownPanel<CollectionSection>
          value={section}
          onChange={setSection}
          options={COLLECTION_SECTIONS.map((value) => ({ value }))}
        />
        <Button
          onClick={() => {
            update(`${section} is complete. Claim it in the Codex`, {
              codex: completeSections([section]),
            });
          }}
        >
          {`Complete this section`}
        </Button>
        <Button
          onClick={() =>
            update("Every chapter and event is complete", {
              codex: completeSections(COLLECTION_SECTIONS),
            })
          }
        >
          {`Complete every chapter and event`}
        </Button>
        <Button
          onClick={() => {
            const { collectibles, wearables } =
              getCodexSectionItems("Cave Dwellers");
            const isNew = (name: string) =>
              [...collectibles, ...wearables].some((entry) => entry === name);
            const without = <T extends object>(items: T) =>
              Object.fromEntries(
                Object.entries(items).filter(([name]) => !isNew(name)),
              ) as T;

            update("Cave Dwellers is empty again, as if it just started", {
              inventory: without(state.inventory),
              wardrobe: without(state.wardrobe),
              codex: {
                ...state.codex,
                registered: without(state.codex?.registered ?? {}),
              },
            });
          }}
        >
          {`Pretend a new chapter just started`}
        </Button>
        <Button
          onClick={() =>
            update("You have everything except the live auction items", {
              codex: {
                ...state.codex,
                registered: {
                  ...state.codex?.registered,
                  ...Object.fromEntries(
                    getFarmBuffEntries(now).map((name) => [name, now]),
                  ),
                },
              },
            })
          }
        >
          {`Complete everything except live auction items`}
        </Button>
        <Button
          onClick={() =>
            update("Every flower has been harvested 5 times", {
              farmActivity: {
                ...state.farmActivity,
                ...Object.fromEntries(
                  getKeys(FLOWERS).map((name) => [`${name} Harvested`, 5]),
                ),
              },
            })
          }
        >
          {`Find every flower`}
        </Button>
        <Button
          onClick={() =>
            update("Every fish and crustacean has been caught 5 times", {
              farmActivity: {
                ...state.farmActivity,
                ...Object.fromEntries(
                  [...getKeys(FISH), ...CRUSTACEANS].map((name) => [
                    `${name} Caught`,
                    5,
                  ]),
                ),
              },
            })
          }
        >
          {`Catch every fish`}
        </Button>
        <Button
          onClick={() =>
            update("Rewards can be claimed again, and the farm buff is off", {
              milestones: {},
              codex: { registered: state.codex?.registered ?? {} },
            })
          }
        >
          {`Reset Codex rewards and farm buff`}
        </Button>
        <Label type="default">{`Shortcuts`}</Label>
        <Button
          onClick={() =>
            update("Added supplies and 100 tickets", {
              inventory: add({
                Rod: 10,
                "Fishing Lure": 10,
                "Archive Ticket": 100,
                ...getArchiveOrders(now)[0].items,
              }),
            })
          }
        >
          {`Give supplies and 100 tickets`}
        </Button>
        <Button
          onClick={() => {
            findMapOnNextCast();
            setMessage("Your next cast will find a map piece");
          }}
        >
          {`Next cast finds a map piece`}
        </Button>
        <Button
          onClick={() =>
            update("Every map is at 8/9 and uncaught", {
              farmActivity: {
                ...state.farmActivity,
                ...Object.fromEntries(
                  ARCHIVE_MARVELS.flatMap((marvel) => [
                    [`${marvel} Map Piece Found`, 8],
                    [`${marvel} Caught`, 0],
                  ]),
                ),
              },
              archive: { ...archive, mapsCompletedAt: undefined },
            })
          }
        >
          {`Set every map to 8/9`}
        </Button>
        <Button
          onClick={() =>
            update("Nautilus map finished back in its chapter, unclaimed", {
              farmActivity: {
                ...state.farmActivity,
                "Nautilus Map Piece Found": 9,
                "Nautilus Caught": 0,
              },
              archive: { ...archive, mapsCompletedAt: undefined },
            })
          }
        >
          {`Finish Nautilus map in its chapter`}
        </Button>
        <Button
          onClick={() =>
            update(`It is now ${nextSeason}`, {
              season: { ...state.season, season: nextSeason },
            })
          }
        >
          {`Change season to ${nextSeason}`}
        </Button>
        <Button
          onClick={() =>
            update("Casts, delivery and chores reset", {
              archive: {
                ...makeArchive(),
                testEvents: archive.testEvents,
                mapsCompletedAt: archive.mapsCompletedAt,
                boughtAt: archive.boughtAt,
              },
            })
          }
        >
          {`Reset today's casts, delivery and chores`}
        </Button>
        <Button
          onClick={() =>
            update("Added an original Nautilus", {
              inventory: add({ Nautilus: 1 }),
            })
          }
        >
          {`Give an original Nautilus`}
        </Button>
        <Button
          disabled={!held.length}
          onClick={() =>
            update(`Sold: ${held.join(", ")}`, {
              inventory: {
                ...state.inventory,
                ...Object.fromEntries(
                  held.map((name) => [name, new Decimal(0)]),
                ),
              },
            })
          }
        >
          {`Sell every Codex item`}
        </Button>
      </div>
    </InnerPanel>
  );
};
