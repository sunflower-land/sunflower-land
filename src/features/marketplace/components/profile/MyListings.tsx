import { Label } from "components/ui/Label";
import Decimal from "decimal.js-light";
import { InnerPanel } from "components/ui/Panel";
import React, { useContext, useState } from "react";
import * as Auth from "features/auth/lib/Provider";

import trade from "assets/icons/trade.png";

import { Context } from "features/game/GameProvider";
import { useSelector } from "@xstate/react";
import { getKeys } from "lib/object";
import { getTradeableDisplay } from "../../lib/tradeables";
import { useLocation, useNavigate, useParams } from "react-router";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import type { InventoryItemName } from "features/game/types/game";
import { Modal } from "components/ui/Modal";
import { ClaimPurchase } from "./ClaimPurchase";
import type { MachineState } from "features/game/lib/gameMachine";
import type { AuthMachineState } from "features/auth/lib/authMachine";
import { RemoveListing } from "../RemoveListing";
import { tradeToId } from "features/marketplace/lib/offers";
import { isTradeResource } from "features/game/actions/tradeLimits";
import { MyTableRow } from "./MyTableRow";
import {
  type CollectionName,
  MARKETPLACE_TAX,
} from "features/game/types/marketplace";
import { Button } from "components/ui/Button";
import { BulkRemoveTrades } from "../BulkRemoveListings";
import { MAX_RESOURCE_LISTINGS } from "../../lib/tradeLimits";
import { playActionSound } from "lib/utils/actionSounds";

const _isCancellingOffer = (state: MachineState) =>
  state.matches("marketplaceListingCancelling");
const _trades = (state: MachineState) => state.context.state.trades;
const _authToken = (state: AuthMachineState) =>
  state.context.user.rawToken as string;
const _state = (state: MachineState) => state.context.state;

type Props = {
  fullHeight?: boolean;
};

export const MyListings: React.FC<Props> = ({ fullHeight = false }) => {
  const { t } = useAppTranslation();
  const params = useParams<{
    collection?: CollectionName;
    id?: string;
    economy?: string;
  }>();

  const routeCollection: CollectionName | undefined =
    params.economy != null && params.id != null && params.collection == null
      ? "economies"
      : params.collection;

  const routeEconomy = params.economy;
  const { gameService } = useContext(Context);

  const { authService } = useContext(Auth.Context);
  const isWorldRoute = useLocation().pathname.includes("/world");

  const usd = gameService.getSnapshot().context.prices.sfl?.usd ?? 0.0;

  const [claimId, setClaimId] = useState<string>();
  const [claimAll, setClaimAll] = useState(false);
  const [removeListingId, setRemoveListingId] = useState<string>();
  const [bulkCancel, setBulkCancel] = useState<boolean>(false);

  const state = useSelector(gameService, _state);
  const isCancellingListing = useSelector(gameService, _isCancellingOffer);
  const trades = useSelector(gameService, _trades);
  const authToken = useSelector(authService, _authToken);

  const navigate = useNavigate();

  const listings = trades.listings ?? {};

  const filteredListings =
    params.id && routeCollection
      ? Object.fromEntries(
          Object.entries(listings).filter(([_, listing]) => {
            const listingItemId = tradeToId({
              details: {
                collection: listing.collection,
                items: listing.items,
              },
            });
            const listingCollection = listing.collection as string;
            if (routeCollection === "economies") {
              return (
                listingCollection === "economies" &&
                listing.economy === routeEconomy &&
                listingItemId === Number(params.id)
              );
            }
            return (
              listing.collection === routeCollection &&
              listingItemId === Number(params.id)
            );
          }),
        )
      : listings;

  const filteredListingIds = getKeys(filteredListings);
  const selectedListing = filteredListings[filteredListingIds[0]];
  const selectedItemName = selectedListing
    ? (getKeys(selectedListing.items ?? {})[0] as InventoryItemName)
    : undefined;
  const showResourceListingCount =
    !!params.id &&
    routeCollection === "collectibles" &&
    !!selectedItemName &&
    isTradeResource(selectedItemName);

  if (filteredListingIds.length === 0) return null;

  // Sold listings waiting to be claimed; `purchase.claimed` takes them all at once.
  const fulfilledIds = filteredListingIds.filter(
    (id) => !!listings[id].fulfilledAt || !!listings[id].boughtAt,
  );
  // What the claim credits: each listing's price minus its trading fee, the
  // same deduction `claimPurchase` makes.
  const fulfilledSfl = fulfilledIds
    .reduce((total, id) => {
      const { sfl, tax } = listings[id];
      return total
        .plus(sfl)
        .minus(tax ?? new Decimal(sfl).mul(MARKETPLACE_TAX));
    }, new Decimal(0))
    .toNumber();

  const claim = (tradeIds: string[]) => {
    gameService.send({ type: "purchase.claimed", tradeIds });
    playActionSound("coins_gain");

    // For on chain items let's fire a refresh
    const hasOnchain = tradeIds.some((id) => !!listings[id]?.signature);

    if (hasOnchain) {
      gameService.send({ type: "RESET" });
    }

    setClaimId(undefined);
    setClaimAll(false);
  };

  const handleHide = () => {
    if (isCancellingListing) return;

    setRemoveListingId(undefined);
  };

  return (
    <>
      <Modal show={!!removeListingId} onHide={handleHide}>
        {!!removeListingId && (
          <RemoveListing
            listingId={removeListingId}
            authToken={authToken}
            onClose={() => setRemoveListingId(undefined)}
          />
        )}
      </Modal>
      <Modal show={!!bulkCancel} onHide={() => setBulkCancel(false)}>
        <BulkRemoveTrades
          ids={Object.keys(filteredListings)}
          type="listings"
          authToken={authToken}
          onClose={() => setBulkCancel(false)}
        />
      </Modal>
      <Modal show={!!claimId} onHide={() => setClaimId(undefined)}>
        {claimId && (
          <ClaimPurchase
            sfl={listings[claimId as string].sfl}
            onClaim={() => claim([claimId])}
            onClose={() => setClaimId(undefined)}
            hasPendingTransaction={!!state.transaction}
            tax={
              // Decimal, like claimPurchase, so the shown fee matches it.
              listings[claimId as string].tax ??
              new Decimal(listings[claimId as string].sfl)
                .mul(MARKETPLACE_TAX)
                .toNumber()
            }
          />
        )}
      </Modal>
      <Modal show={claimAll} onHide={() => setClaimAll(false)}>
        {claimAll && (
          <ClaimPurchase
            sfl={fulfilledSfl}
            onClaim={() => claim(fulfilledIds)}
            onClose={() => setClaimAll(false)}
            hasPendingTransaction={!!state.transaction}
          />
        )}
      </Modal>

      <InnerPanel
        className={fullHeight ? "flex h-full min-h-0 flex-col" : "mb-1"}
      >
        <div
          className={fullHeight ? "flex h-full min-h-0 flex-col p-2" : "p-2"}
        >
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1">
              <Label type="default" icon={trade}>
                {t("marketplace.myListings")}
              </Label>
              {showResourceListingCount && (
                <Label type="default">
                  {`${filteredListingIds.length}/${MAX_RESOURCE_LISTINGS}`}
                </Label>
              )}
            </div>
            <div className="flex items-center gap-1">
              {fulfilledIds.length > 1 && (
                <Button
                  className="w-fit h-8 rounded-none"
                  onClick={() => setClaimAll(true)}
                >
                  <p className="text-xxs sm:text-sm">
                    {t("marketplace.claimAll", { count: fulfilledIds.length })}
                  </p>
                </Button>
              )}
              <Button
                className="w-fit h-8 rounded-none"
                onClick={() => setBulkCancel(true)}
              >
                <p className="text-xxs sm:text-sm">
                  {t("marketplace.bulkCancel")}
                </p>
              </Button>
            </div>
          </div>
          <div
            className={fullHeight ? "flex min-h-0 flex-1" : "flex flex-wrap"}
          >
            {filteredListingIds.length === 0 ? (
              <p className="text-sm">{t("marketplace.noMyListings")}</p>
            ) : (
              <div
                className={`w-full relative border-collapse mb-2 scrollable overflow-y-auto overflow-x-hidden ${
                  fullHeight ? "h-full min-h-0" : "max-h-[200px]"
                }`}
              >
                {filteredListingIds.map((id, index) => {
                  const listing = listings[id];
                  const itemName = getKeys(
                    listing.items ?? {},
                  )[0] as InventoryItemName;
                  const itemId = tradeToId({
                    details: {
                      collection: listing.collection,
                      items: listing.items,
                    },
                  });
                  const details = getTradeableDisplay({
                    id: itemId,
                    type: listing.collection,
                    state,
                  });

                  const isResource =
                    isTradeResource(itemName) &&
                    listing.collection === "collectibles";

                  const quantity = listing.items[itemName];
                  const price = listing.sfl;
                  const unitPrice = price / (quantity ?? 1);

                  return (
                    <MyTableRow
                      key={id}
                      index={index}
                      id={id}
                      pageItemId={params.id ?? ""}
                      itemId={itemId}
                      itemName={itemName}
                      quantity={quantity ?? 0}
                      price={price}
                      collection={listing.collection}
                      unitPrice={unitPrice}
                      usdPrice={usd}
                      isFulfilled={!!listing.fulfilledAt || !!listing.boughtAt}
                      isResource={isResource}
                      fee={listing.tax ?? listing.sfl * MARKETPLACE_TAX}
                      onCancel={() => setRemoveListingId(id)}
                      onRowClick={() => {
                        const base = `${isWorldRoute ? "/world" : ""}/marketplace`;
                        const listingCol = listing.collection as string;
                        if (listingCol === "economies" && listing.economy) {
                          navigate(
                            `${base}/economies/${listing.economy}/${itemId}`,
                          );
                          return;
                        }
                        navigate(`${base}/${details.type}/${itemId}`);
                      }}
                      onClaim={() => setClaimId(id)}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </InnerPanel>
    </>
  );
};
