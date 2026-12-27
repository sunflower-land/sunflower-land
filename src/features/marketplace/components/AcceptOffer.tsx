import React, { useContext } from "react";

import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import {
  getResourceTax,
  MARKETPLACE_TAX,
  type Offer,
} from "features/game/types/marketplace";
import { useAppTranslation } from "lib/i18n/useAppTranslations";

import { useSelector } from "@xstate/react";
import { GameWallet } from "features/wallet/Wallet";
import type { TradeableDisplay } from "../lib/tradeables";
import confetti from "canvas-confetti";
import { getBasketItems } from "features/island/hud/components/inventory/utils/inventory";
import { KNOWN_ITEMS } from "features/game/types";
import { ITEM_NAMES } from "features/game/types/bumpkin";
import {
  type BlockchainEvent,
  type Context as ContextType,
  isAccountTradedWithin90Days,
  selectGameState,
} from "features/game/lib/gameMachine";
import { useOnMachineTransition } from "lib/utils/hooks/useOnMachineTransition";
import { Context } from "features/game/GameProvider";
import { TradeableSummary } from "./TradeableSummary";
import { calculateTradePoints } from "features/game/events/landExpansion/addTradePoints";
import type { InventoryItemName } from "features/game/types/game";
import { hasReputation, Reputation } from "features/game/lib/reputation";
import { RequiredReputation } from "features/island/hud/components/reputation/Reputation";
import { isFaceVerified } from "features/retreat/components/personhood/lib/faceRecognition";
import { FaceRecognition } from "features/retreat/components/personhood/FaceRecognition";
import { isTradeResource } from "features/game/actions/tradeLimits";
import {
  MinigameCurrencyDisclaimerPanel,
  showsMinigameCurrencyDisclaimer,
} from "./MinigameCurrencyDisclaimerPanel";
import { SUNNYSIDE } from "assets/sunnyside";
import Decimal from "decimal.js-light";
import { useNow } from "lib/utils/hooks/useNow";
import {
  Locked,
  useIsLocked,
} from "features/retreat/components/personhood/Locked";
import { playActionSound } from "lib/utils/actionSounds";

const AcceptOfferContent: React.FC<{
  onClose: () => void;
  authToken: string;
  display: TradeableDisplay;
  offer: Offer;
  itemId: number;
  availableBalance?: number;
  onOfferAccepted: () => void;
}> = ({
  onClose,
  display,
  itemId,
  authToken,
  offer,
  availableBalance,
  onOfferAccepted,
}) => {
  const { t } = useAppTranslation();

  const { gameService } = useContext(Context);
  const state = useSelector(gameService, selectGameState);
  const now = useNow();
  const hasTradeReputation = hasReputation({
    game: state,
    reputation: Reputation.Cropkeeper,
    now,
  });
  // A hold stops the account trading; say so instead of a form that fails.
  const locked = useIsLocked();
  const accountTradedRecently = useSelector(gameService, (s) =>
    isAccountTradedWithin90Days(s.context),
  );

  useOnMachineTransition<ContextType, BlockchainEvent>(
    gameService,
    "marketplaceAcceptingSuccess",
    "playing",
    onOfferAccepted,
  );

  useOnMachineTransition<ContextType, BlockchainEvent>(
    gameService,
    "marketplaceAccepting",
    "marketplaceAcceptingSuccess",
    confetti,
  );

  const confirm = async () => {
    if (accountTradedRecently) return;
    gameService.send({
      type: "marketplace.offerAccepted",
      effect: {
        type: "marketplace.offerAccepted",
        id: offer.tradeId,
      },
      authToken,
    });
    const sub = gameService.subscribe((state) => {
      if (state.matches("marketplaceAccepting")) return;
      sub.unsubscribe();
      if (state.matches("marketplaceAcceptingSuccess")) playActionSound("sell");
    });

    onClose();
  };

  let hasItem = false;

  if (display.type === "collectibles") {
    const name = KNOWN_ITEMS[itemId];
    const isResource = isTradeResource(name as InventoryItemName);

    hasItem = isResource
      ? !!getBasketItems(state.inventory)[name]?.gte(offer.quantity)
      : !!state.inventory[name]?.gte(offer.quantity);
  }

  if (display.type === "wearables") {
    const name = ITEM_NAMES[itemId];
    hasItem = !!state.wardrobe[name];
  }

  if (display.type === "buds") {
    hasItem = !!state.buds?.[itemId];
  }

  if (display.type === "pets") {
    hasItem = !!state.pets?.nfts?.[itemId];
  }

  if (display.type === "economies") {
    // Economy token balances live in the API-provided `balance`, not the
    // game inventory, so check against that rather than `state.inventory`.
    hasItem = (availableBalance ?? 0) >= offer.quantity;
  }

  const estTradePoints =
    offer.sfl === 0
      ? 0
      : calculateTradePoints({
          sfl: offer.sfl,
          points: 1,
        }).multipliedPoints;

  if (
    isTradeResource(display.name as InventoryItemName) &&
    !isFaceVerified({ game: state })
  ) {
    return (
      <>
        <img
          src={SUNNYSIDE.icons.close}
          onClick={onClose}
          className="w-8 h-8 absolute -top-10 right-2 cursor-pointer"
        />
        <FaceRecognition />
      </>
    );
  }

  if (locked) return <Locked />;

  let tax = new Decimal(offer.sfl).mul(MARKETPLACE_TAX);
  if (
    display.type === "collectibles" &&
    isTradeResource(display.name as InventoryItemName)
  ) {
    tax = getResourceTax({ game: state, now }).mul(offer.sfl);
  }

  return (
    <>
      <div className="p-2">
        <div className="flex justify-between mb-2">
          <Label type="default" className="-ml-1">
            {t("marketplace.acceptOffer")}
          </Label>
          {!hasTradeReputation && (
            <RequiredReputation reputation={Reputation.Cropkeeper} />
          )}
        </div>
        <TradeableSummary
          display={display}
          sfl={offer.sfl}
          tax={tax}
          quantity={offer.quantity}
          estTradePoints={estTradePoints}
        />
        {showsMinigameCurrencyDisclaimer(display.name) && (
          <MinigameCurrencyDisclaimerPanel className="mt-3" />
        )}
      </div>

      {!hasItem && (
        <Label type="danger" className="my-2">
          {`You do not have ${display.translatedName ?? display.name}`}
        </Label>
      )}

      <div className="flex">
        <Button className="mr-1" onClick={() => onClose()}>
          {t("cancel")}
        </Button>
        <Button
          disabled={!hasTradeReputation || !hasItem || accountTradedRecently}
          onClick={() => confirm()}
          className="relative"
        >
          <span>{t("confirm")}</span>
        </Button>
      </div>
    </>
  );
};

export const AcceptOffer: React.FC<{
  onClose: () => void;
  authToken: string;
  display: TradeableDisplay;
  offer: Offer;
  itemId: number;
  availableBalance?: number;
  onOfferAccepted: () => void;
}> = ({
  onClose,
  authToken,
  display,
  offer,
  itemId,
  availableBalance,
  onOfferAccepted,
}) => {
  if (offer.type === "onchain") {
    return (
      <GameWallet action="marketplace">
        <AcceptOfferContent
          onClose={onClose}
          authToken={authToken}
          display={display}
          offer={offer}
          itemId={itemId}
          availableBalance={availableBalance}
          onOfferAccepted={onOfferAccepted}
        />
      </GameWallet>
    );
  }

  return (
    <AcceptOfferContent
      onClose={onClose}
      authToken={authToken}
      display={display}
      offer={offer}
      itemId={itemId}
      availableBalance={availableBalance}
      onOfferAccepted={onOfferAccepted}
    />
  );
};
