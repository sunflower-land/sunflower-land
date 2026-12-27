import React, { useContext, useState } from "react";
import { useSelector } from "@xstate/react";
import { useConnection } from "wagmi";
import { ronin, saigon } from "@wagmi/core/chains";
import { isAddress } from "viem";

import farmImg from "assets/brand/nft.png";

import * as AuthProvider from "features/auth/lib/Provider";
import { SomethingWentWrong } from "features/auth/components/SomethingWentWrong";
import { transferAccount } from "features/farming/hud/actions/transfer";
import { Button } from "components/ui/Button";
import { SUNNYSIDE } from "assets/sunnyside";
import { wallet } from "lib/blockchain/wallet";
import { Context } from "features/game/GameProvider";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { GameWallet } from "features/wallet/Wallet";
import { isFaceVerified } from "features/retreat/components/personhood/lib/faceRecognition";
import { FaceRecognition } from "features/retreat/components/personhood/FaceRecognition";
import { CONFIG } from "lib/config";
import { isWaypointWalletDisabled } from "lib/flags";
import { RoninMigration } from "./RoninMigration";
import type { AuthMachineState } from "features/auth/lib/authMachine";

const _authMachineState = (state: AuthMachineState) => state;

const RONIN_CHAIN_ID = CONFIG.NETWORK === "mainnet" ? ronin.id : saigon.id;

const transferring = SUNNYSIDE.npcs.minting;
export const TransferAccount: React.FC = () => {
  const { t } = useAppTranslation();

  const { authService } = useContext(AuthProvider.Context);
  const { gameService } = useContext(Context);
  const authState = useSelector(authService, _authMachineState);

  const { chainId } = useConnection();

  const [receiver, setReceiver] = useState({ address: "" });
  const [state, setState] = useState<"idle" | "loading" | "error" | "success">(
    "idle",
  );

  const transfer = async () => {
    setState("loading");
    try {
      await transferAccount({
        receiver: receiver.address,
        farmId: gameService.getSnapshot().context.farmId,
        token: authState.context.user.rawToken as string,
        account: wallet.getConnection() as string,
        nftId: gameService.getSnapshot().context.nftId!,
      });
      setState("success");
    } catch {
      setState("error");
    }
  };

  const handleContinue = () => {
    // Kick them back to the main screen
    window.location.href = window.location.pathname;
  };

  if (!isFaceVerified({ game: gameService.getSnapshot().context.state })) {
    return <FaceRecognition />;
  }

  if (chainId === RONIN_CHAIN_ID && !isWaypointWalletDisabled()) {
    return <RoninMigration />;
  }

  if (state === "success") {
    return (
      <div className="flex flex-col items-center">
        <img
          src={farmImg}
          className="w-64 md-mt-2"
          alt="Sunflower-Land Farm Account NFT Image"
        />
        <span style={{ wordBreak: "break-word" }} className="text-center mb-2">
          {t("transfer.Account", {
            farmID: gameService.getSnapshot().context.farmId,
            receivingAddress: receiver.address,
          })}
        </span>
        <Button onClick={handleContinue}>{t("continue")}</Button>
      </div>
    );
  }

  if (state === "error") {
    return <SomethingWentWrong />;
  }

  if (state === "loading") {
    return (
      <div className="flex flex-col text-center items-center p-2">
        <span>{t("transfer.Farm")}</span>
        <img src={transferring} className="w-1/2 mt-2" />
        <span className="text-xs mt-4 underline mb-1">
          {t("transfer.Refresh")}
        </span>
      </div>
    );
  }

  return (
    <div className="p-2">
      <p>{t("transfer.account")}</p>
      <p className="text-xs mt-2">{t("transfer.address")}</p>
      <input
        type="text"
        name="farmId"
        className="text-shadow shadow-inner shadow-black bg-brown-200 w-full p-2"
        value={receiver.address}
        onChange={(e) => setReceiver({ address: e.target.value })}
      />
      <div className="flex items-start">
        <img
          src={SUNNYSIDE.icons.expression_alerted}
          className="h-6 pt-2 pr-2"
        />
        <span className="text-xs mt-2">{t("transfer.sure.address")}</span>
      </div>
      <Button
        className="mt-2"
        onClick={transfer}
        disabled={!isAddress(receiver.address.toLowerCase())}
      >
        {t("transfer")}
      </Button>
      <a
        href="https://docs.sunflower-land.com/start-here/how-to-start"
        className="underline text-xxs"
        target="_blank"
        rel="noopener noreferrer"
      >
        {t("read.more")}
      </a>
    </div>
  );
};

export const TransferAccountWrapper: React.FC = () => (
  <GameWallet action={"transfer"}>
    <TransferAccount />
  </GameWallet>
);
