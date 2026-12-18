import { Label } from "components/ui/Label";
import { InnerPanel, Panel } from "components/ui/Panel";
import React, { useContext, useState } from "react";
import * as Auth from "features/auth/lib/Provider";
import { Context } from "features/game/GameProvider";
import { useSelector } from "@xstate/react";
import { getKeys } from "lib/object";
import { getTradeableDisplay } from "../../lib/tradeables";
import { tradeToId } from "../../lib/offers";
import type { CollectionName } from "features/game/types/marketplace";
import { useLocation, useNavigate, useParams } from "react-router";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { Modal } from "components/ui/Modal";
import { RemoveOffer } from "../RemoveOffer";
import { ClaimReward } from "features/game/expansion/components/ClaimReward";
import { NPC_WEARABLES } from "lib/npcs";
import type { AuthMachineState } from "features/auth/lib/authMachine";
import type { InventoryItemName } from "features/game/types/game";
import { formatNumber } from "lib/utils/formatNumber";
import { isTradeResource } from "features/game/actions/tradeLimits";
import { MyTableRow } from "./MyTableRow";

import lock from "assets/icons/lock.png";
import trade from "assets/icons/trade.png";
import { BulkRemoveTrades } from "../BulkRemoveListings";
import { Button } from "components/ui/Button";
import { MAX_ITEM_OFFERS } from "../../lib/tradeLimits";
import type { MachineState } from "features/game/lib/gameMachine";

const _gameMachineState = (state: MachineState) => state;
const _authToken = (state: AuthMachineState) =>
  state.context.user.rawToken as string;

type Props = {
  fullHeight?: boolean;
};

export const MyOffers: React.FC<Props> = ({ fullHeight = false }) => {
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
  const isWorldRoute = useLocation().pathname.includes("/world");

  const { gameService } = useContext(Context);
  const { authService } = useContext(Auth.Context);
  const gameState = useSelector(gameService, _gameMachineState);

  const [claimId, setClaimId] = useState<string>();
  const [removeId, setRemoveId] = useState<string>();
  const [bulkCancel, setBulkCancel] = useState<boolean>(false);

  const authToken = useSelector(authService, _authToken);

  const { trades } = gameState.context.state;
  const offers = trades.offers ?? {};

  const filteredOffers =
    params.id && routeCollection
      ? Object.fromEntries(
          Object.entries(offers).filter(([_, offer]) => {
            const offerItemId = tradeToId({
              details: {
                collection: offer.collection,
                items: offer.items,
              },
            });
            const offerCollection = offer.collection as string;
            if (routeCollection === "economies") {
              return (
                offerCollection === "economies" &&
                offer.economy === routeEconomy &&
                offerItemId === Number(params.id)
              );
            }
            return (
              offer.collection === routeCollection &&
              offerItemId === Number(params.id)
            );
          }),
        )
      : offers;

  const filteredOfferIds = getKeys(filteredOffers);
  const selectedOffer = filteredOffers[filteredOfferIds[0]];
  const selectedItemName = selectedOffer
    ? (getKeys(selectedOffer.items ?? {})[0] as InventoryItemName)
    : undefined;
  const showResourceOfferCount =
    !!params.id &&
    routeCollection === "collectibles" &&
    !!selectedItemName &&
    isTradeResource(selectedItemName);

  const navigate = useNavigate();

  if (filteredOfferIds.length === 0) return null;

  const escrowedSFL = getKeys(offers).reduce(
    (total, id) => total + offers[id].sfl,
    0,
  );

  const claim = () => {
    const offer = offers[claimId as string];

    gameService.send({ type: "offer.claimed", tradeIds: [claimId] });

    // For on chain items let's fire a refresh
    if (offer.signature) {
      gameService.send({ type: "RESET" });
    }

    setClaimId(undefined);
  };

  const usd = gameService.getSnapshot().context.prices.sfl?.usd ?? 0.0;

  return (
    <>
      <Modal show={!!claimId} onHide={() => setClaimId(undefined)}>
        <Panel bumpkinParts={NPC_WEARABLES["hammerin harry"]}>
          <ClaimReward
            onClaim={claim}
            onClose={() => setClaimId(undefined)}
            reward={{
              id: "offer-claimed",
              items:
                offers[claimId as string]?.collection === "collectibles"
                  ? offers[claimId as string].items
                  : {},
              wearables:
                offers[claimId as string]?.collection === "wearables"
                  ? offers[claimId as string].items
                  : {},
              sfl: 0,
              coins: 0,
              message: t("marketplace.offerClaimed"),
            }}
          />
        </Panel>
      </Modal>

      <Modal show={!!removeId} onHide={() => setRemoveId(undefined)}>
        <RemoveOffer
          authToken={authToken}
          id={removeId as string}
          offer={offers[removeId as string]}
          onClose={() => setRemoveId(undefined)}
        />
      </Modal>

      <Modal show={!!bulkCancel} onHide={() => setBulkCancel(false)}>
        <BulkRemoveTrades
          ids={Object.keys(filteredOffers)}
          type="offers"
          authToken={authToken}
          onClose={() => setBulkCancel(false)}
        />
      </Modal>

      <InnerPanel
        className={fullHeight ? "flex h-full min-h-0 flex-col" : "mb-1"}
      >
        <div
          className={fullHeight ? "flex h-full min-h-0 flex-col p-2" : "p-2"}
        >
          <div className="flex justify-between flex-col mb-2">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-1">
                <Label type="default" icon={trade}>
                  {t("marketplace.myOffers")}
                </Label>
                {showResourceOfferCount && (
                  <Label type="default">
                    {`${filteredOfferIds.length}/${MAX_ITEM_OFFERS}`}
                  </Label>
                )}
              </div>
              <Button
                className="w-fit h-8 rounded-none"
                onClick={() => setBulkCancel(true)}
              >
                <p className="text-xxs sm:text-sm">
                  {t("marketplace.bulkCancel")}
                </p>
              </Button>
            </div>
            <Label type="formula" icon={lock}>
              {t("marketplace.sflEscrowed", {
                sfl: formatNumber(escrowedSFL, { decimalPlaces: 4 }),
              })}
            </Label>
          </div>
          <div
            className={fullHeight ? "flex min-h-0 flex-1" : "flex flex-wrap"}
          >
            {filteredOfferIds.length === 0 ? (
              <p className="text-sm">{t("marketplace.noMyOffers")}</p>
            ) : (
              <div
                className={`w-full relative border-collapse mb-2 scrollable overflow-y-auto overflow-x-hidden ${
                  fullHeight ? "h-full min-h-0" : "max-h-[200px]"
                }`}
              >
                {filteredOfferIds.map((id, index) => {
                  const offer = filteredOffers[id];
                  const itemName = getKeys(
                    offer.items ?? {},
                  )[0] as InventoryItemName;
                  const itemId = tradeToId({
                    details: {
                      collection: offer.collection,
                      items: offer.items,
                    },
                  });
                  const details = getTradeableDisplay({
                    id: itemId,
                    type: offer.collection,
                    state: gameState.context.state,
                  });

                  const isResource =
                    isTradeResource(itemName) &&
                    offer.collection === "collectibles";

                  const quantity = offer.items[itemName];
                  const price = offer.sfl;
                  const unitPrice = price / (quantity ?? 1);

                  return (
                    <MyTableRow
                      key={index}
                      index={index}
                      id={id}
                      itemId={itemId}
                      pageItemId={params.id ?? ""}
                      itemName={itemName}
                      quantity={quantity ?? 0}
                      price={price}
                      collection={offer.collection}
                      unitPrice={unitPrice}
                      usdPrice={usd}
                      isFulfilled={!!offer.fulfilledAt}
                      isResource={isResource}
                      onCancel={() => setRemoveId(id)}
                      fee={0}
                      onRowClick={() => {
                        const base = `${isWorldRoute ? "/world" : ""}/marketplace`;
                        const offerCol = offer.collection as string;
                        if (offerCol === "economies" && offer.economy) {
                          navigate(
                            `${base}/economies/${offer.economy}/${itemId}`,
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
