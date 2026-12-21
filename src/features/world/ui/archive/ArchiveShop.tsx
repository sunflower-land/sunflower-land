import React, { useContext, useRef, useState } from "react";
import { useSelector } from "@xstate/react";
import Decimal from "decimal.js-light";
import isEqual from "lodash.isequal";

import { SUNNYSIDE } from "assets/sunnyside";
import mapIcon from "assets/icons/map.webp";
import { Box } from "components/ui/Box";
import { Button } from "components/ui/Button";
import { DropdownPanel } from "components/ui/DropdownPanel";
import { Label } from "components/ui/Label";
import { RequirementLabel } from "components/ui/RequirementsLabel";
import { SplitScreenView } from "components/ui/SplitScreenView";
import { CraftingRequirements } from "components/ui/layouts/CraftingRequirements";
import { Context } from "features/game/GameProvider";
import { hasCodexEntry } from "features/game/lib/codexRegistration";
import type { MachineState } from "features/game/lib/gameMachine";
import {
  ARCHIVE_PLACEHOLDERS,
  MAP_PIECES_REQUIRED,
  REPLICAS,
  getArchiveEventItems,
  getArchiveEventWearables,
  getArchivePrice,
  getArchivePurchaseLimit,
  getArchiveWearablePrice,
  getArchiveShop,
  isReplica,
} from "features/game/types/archive";
import {
  CHAPTER_BANNER_IMAGES,
  type ChapterName,
} from "features/game/types/chapters";
import {
  ARCHIVE_EVENTS,
  getActiveArchiveEvents,
  type ArchiveEventName,
  type ArchiveEventRun,
} from "features/game/types/archiveEvents";
import type { InventoryItemName } from "features/game/types/game";
import { COLLECTIBLE_BUFF_LABELS } from "features/game/types/collectibleItemBuffs";
import {
  WEARABLE_REPLICAS,
  isWearableReplica,
  type WearableReplicaName,
} from "features/game/types/wearableReplicas";
import { getWearableImage } from "features/game/lib/getWearableImage";
import type { MarineMarvelName } from "features/game/types/fishing";
import {
  ITEM_DETAILS,
  getTranslatedItemName,
} from "features/game/types/images";
import {
  REQUIRED_CHEERS,
  type MonumentName,
} from "features/game/types/monuments";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useNow } from "lib/utils/hooks/useNow";
import { EVENT_LABELS, EventTimer } from "./EventHeader";
import { ReplicaLabel } from "./ReplicaLabel";
import { WearablePreview } from "./WearablePreview";

const _state = (state: MachineState) => state.context.state;

type Selected =
  | { type: "item"; name: InventoryItemName }
  | { type: "wearable"; name: WearableReplicaName }
  | { type: "shard"; marvel: MarineMarvelName }
  | { type: "banner"; chapter: ChapterName };

/** One chapter or running event: what the list shows at a time. */
type ShopGroup = {
  name: ChapterName | ArchiveEventName;
  label: string;
  icon: string;
  event?: ArchiveEventRun;
  /** Everything but the wearables. */
  offers: Selected[];
  wearables: WearableReplicaName[];
};

const isMonument = (name: InventoryItemName): name is MonumentName =>
  name in REQUIRED_CHEERS;

/** The shop tab of Archie's window. */
export const ArchiveShop: React.FC = () => {
  const { gameService } = useContext(Context);
  const state = useSelector(gameService, _state);
  const { t } = useAppTranslation();
  // Live, so an event leaves the shop when it ends
  const now = useNow({ live: true });
  const divRef = useRef<HTMLDivElement>(null);

  const [groupName, setGroupName] = useState<ShopGroup["name"]>();
  const [selection, setSelection] = useState<Selected>();

  // Caught fish and full maps need no more shards
  const needsShard = (marvel: MarineMarvelName) =>
    !state.farmActivity[`${marvel} Caught`] &&
    (state.farmActivity[`${marvel} Map Piece Found`] ?? 0) <
      MAP_PIECES_REQUIRED;

  const groups: ShopGroup[] = [
    // Limited time, so they come first and open first
    ...getActiveArchiveEvents({ game: state, now }).map((event) => ({
      name: event.name,
      label: t(EVENT_LABELS[event.name]),
      icon: ITEM_DETAILS[ARCHIVE_EVENTS[event.name].icon].image,
      event,
      offers: getArchiveEventItems(event.name).map(
        (name): Selected => ({ type: "item", name }),
      ),
      wearables: getArchiveEventWearables(event.name),
    })),
    ...getArchiveShop(now).map(
      ({ chapter, items, marvels, banner, wearables }) => ({
        name: chapter,
        label: chapter,
        icon: CHAPTER_BANNER_IMAGES[`${chapter} Banner`],
        offers: [
          ...items.map((name): Selected => ({ type: "item", name })),
          ...marvels
            // The last shard stays until something else is picked, so a second
            // tap on Buy can't land on another item
            .filter(
              (marvel) =>
                needsShard(marvel) ||
                (selection?.type === "shard" && selection.marvel === marvel),
            )
            .map((marvel): Selected => ({ type: "shard", marvel })),
          ...(banner ? [{ type: "banner", chapter } as const] : []),
        ],
        wearables,
      }),
    ),
  ].filter(({ offers, wearables }) => offers.length + wearables.length > 0);

  // An event's group leaves when it ends
  const group = groups.find(({ name }) => name === groupName) ?? groups[0];
  const offers: Selected[] = [
    ...group.offers,
    ...group.wearables.map((name): Selected => ({ type: "wearable", name })),
  ];
  const selected =
    offers.find((offer) => selection && isEqual(offer, selection)) ?? offers[0];

  const getPrice = (item: Selected) => {
    if (item.type === "item") {
      return getArchivePrice({ name: item.name, game: state, now }) ?? 0;
    }
    if (item.type === "wearable") {
      return (
        getArchiveWearablePrice({ name: item.name, game: state, now }) ?? 0
      );
    }
    return item.type === "shard"
      ? ARCHIVE_PLACEHOLDERS.MAP_SHARD_PRICE
      : ARCHIVE_PLACEHOLDERS.BANNER_TICKET_PRICE;
  };
  const price = getPrice(selected);

  const hasReachedLimit =
    (selected.type === "item" || selected.type === "wearable") &&
    !!getArchivePurchaseLimit({ name: selected.name, game: state });

  const tickets = state.inventory["Archive Ticket"] ?? new Decimal(0);

  const hasBanner = (chapter: ChapterName) =>
    hasCodexEntry(state, `${chapter} Banner`);

  const isInCodex = (name: InventoryItemName) =>
    hasCodexEntry(state, isReplica(name) ? REPLICAS[name] : name);

  /** Whether a replica's original is in the player's inventory or wardrobe. */
  const ownsOriginal = (name: InventoryItemName | WearableReplicaName) =>
    isReplica(name)
      ? !!state.inventory[REPLICAS[name]]?.gt(0)
      : isWearableReplica(name) && !!state.wardrobe[WEARABLE_REPLICAS[name]];

  /** Owning the original says more than it being in the Codex, so it wins. */
  const getStatusLabel = (
    name: InventoryItemName | WearableReplicaName,
    isFound: boolean,
  ) =>
    (ownsOriginal(name) || isFound) && (
      <Label
        type="success"
        icon={SUNNYSIDE.icons.confirm}
        className="self-center"
      >
        {t(
          ownsOriginal(name)
            ? "archive.shop.ownsOriginal"
            : "archive.shop.owned",
        )}
      </Label>
    );

  const getBox = (offer: Selected) => {
    switch (offer.type) {
      case "item":
        return {
          image: ITEM_DETAILS[offer.name].image,
          count: state.inventory[offer.name],
        };
      case "wearable":
        return {
          image: getWearableImage(offer.name),
          count: new Decimal(state.wardrobe[offer.name] ?? 0),
        };
      case "shard":
        return {
          image: mapIcon,
          secondaryImage: ITEM_DETAILS[offer.marvel].image,
          hideCount: true,
        };
      case "banner":
        return {
          image: CHAPTER_BANNER_IMAGES[`${offer.chapter} Banner`],
          secondaryImage: ITEM_DETAILS["Archive Ticket"].image,
          hideCount: true,
        };
    }
  };

  const renderOffer = (offer: Selected) => (
    <Box
      key={JSON.stringify(offer)}
      parentDivRef={divRef}
      isSelected={isEqual(offer, selected)}
      onClick={() => setSelection(offer)}
      {...getBox(offer)}
    />
  );

  return (
    <SplitScreenView
      divRef={divRef}
      panel={
        selected.type === "item" ? (
          <CraftingRequirements
            gameState={state}
            details={{ item: selected.name }}
            boost={COLLECTIBLE_BUFF_LABELS[selected.name]?.(state)}
            label={isReplica(selected.name) ? <ReplicaLabel /> : undefined}
            requirements={{
              resources: {
                "Archive Ticket": new Decimal(price),
              },
            }}
            actionView={
              <div className="flex flex-col gap-1">
                {!isReplica(selected.name) && (
                  <p className="text-xxs text-center px-1">
                    {isMonument(selected.name)
                      ? t("archive.shop.original", {
                          helps: REQUIRED_CHEERS[selected.name],
                        })
                      : COLLECTIBLE_BUFF_LABELS[selected.name]
                        ? t("archive.shop.keepsBoost")
                        : t("archive.shop.originalItem")}
                  </p>
                )}
                {getStatusLabel(selected.name, isInCodex(selected.name))}
                <Button
                  disabled={tickets.lt(price) || hasReachedLimit}
                  onClick={() =>
                    gameService.send({
                      type: "archiveItem.bought",
                      name: selected.name,
                    })
                  }
                >
                  {t(hasReachedLimit ? "season.megastore.alreadyOwned" : "buy")}
                </Button>
              </div>
            }
          />
        ) : selected.type === "wearable" ? (
          <div className="flex flex-col items-center p-1 gap-2">
            <span className="text-sm text-center">{selected.name}</span>
            <ReplicaLabel />
            <WearablePreview
              equipped={state.bumpkin.equipped}
              name={selected.name}
            />
            <p className="text-xs text-center">
              {t("archive.shop.wearableDescription")}
            </p>
            <RequirementLabel
              type="item"
              item="Archive Ticket"
              balance={tickets}
              requirement={new Decimal(price)}
            />
            {getStatusLabel(
              selected.name,
              hasCodexEntry(state, WEARABLE_REPLICAS[selected.name]),
            )}
            <Button
              disabled={tickets.lt(price) || hasReachedLimit}
              onClick={() =>
                gameService.send({
                  type: "archiveWearable.bought",
                  name: selected.name,
                })
              }
            >
              {t(hasReachedLimit ? "season.megastore.alreadyOwned" : "buy")}
            </Button>
          </div>
        ) : selected.type === "banner" ? (
          <div className="flex flex-col items-center p-1 gap-2">
            <span className="text-sm text-center">
              {t("archive.shop.bannerTicket", { chapter: selected.chapter })}
            </span>
            <Box
              hideCount
              image={CHAPTER_BANNER_IMAGES[`${selected.chapter} Banner`]}
              secondaryImage={ITEM_DETAILS["Archive Ticket"].image}
            />
            <p className="text-xs text-center">
              {t("archive.shop.bannerTicketDescription", {
                chapter: selected.chapter,
              })}
            </p>
            <RequirementLabel
              type="item"
              item="Archive Ticket"
              balance={tickets}
              requirement={new Decimal(price)}
            />
            {hasBanner(selected.chapter) && (
              <Label type="success" icon={SUNNYSIDE.icons.confirm}>
                {t("archive.shop.owned")}
              </Label>
            )}
            <Button
              disabled={tickets.lt(price) || hasBanner(selected.chapter)}
              onClick={() =>
                gameService.send({
                  type: "bannerTicket.bought",
                  chapter: selected.chapter,
                })
              }
            >
              {t("buy")}
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-center p-1 gap-2">
            <span className="text-sm text-center">
              {t("archive.shop.shardName", {
                marvel: getTranslatedItemName(selected.marvel),
              })}
            </span>
            <Box
              hideCount
              image={mapIcon}
              secondaryImage={ITEM_DETAILS[selected.marvel].image}
            />
            <p className="text-xs text-center">
              {t("archive.shop.shardDescription", {
                marvel: getTranslatedItemName(selected.marvel),
              })}
            </p>
            <Label type="default">
              {t("archive.fishing.pieces", {
                count:
                  state.farmActivity[`${selected.marvel} Map Piece Found`] ?? 0,
                total: MAP_PIECES_REQUIRED,
              })}
            </Label>
            <RequirementLabel
              type="item"
              item="Archive Ticket"
              balance={tickets}
              requirement={new Decimal(price)}
            />
            <Button
              disabled={tickets.lt(price) || !needsShard(selected.marvel)}
              onClick={() =>
                gameService.send({
                  type: "mapShard.bought",
                  marvel: selected.marvel,
                })
              }
            >
              {t("buy")}
            </Button>
          </div>
        )
      }
      content={
        <div className="pl-1 w-full">
          <div className="flex flex-wrap justify-between items-center gap-1 mb-1">
            <span className="text-xs">{t("archive.shop.items")}</span>
            <Label type="default" icon={ITEM_DETAILS["Archive Ticket"].image}>
              {tickets.toString()}
            </Label>
          </div>
          <DropdownPanel<ShopGroup["name"]>
            className="mb-2 mr-1"
            value={group.name}
            onChange={(name) => {
              setGroupName(name);
              setSelection(undefined);
            }}
            options={groups.map(({ name, label, icon }) => ({
              value: name,
              label,
              icon,
            }))}
          />
          {group.event && (
            <div className="ml-1 mb-1">
              <EventTimer event={group.event} now={now} />
            </div>
          )}
          <div className="flex flex-wrap mb-2">
            {group.offers.map(renderOffer)}
          </div>
          {group.wearables.length > 0 && (
            <>
              <Label type="default" className="ml-1">
                {t("wearables")}
              </Label>
              <div className="flex flex-wrap">
                {group.wearables.map((name) =>
                  renderOffer({ type: "wearable", name }),
                )}
              </div>
            </>
          )}
        </div>
      }
    />
  );
};
