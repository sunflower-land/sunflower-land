import React from "react";
import { Button } from "components/ui/Button";
import { Modal } from "components/ui/Modal";
import { Panel } from "components/ui/Panel";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useIsPWA } from "lib/utils/hooks/useIsPWA";
import { isMobile } from "mobile-device-detect";
import { useContext, useEffect, useState } from "react";
import {
  type Connector,
  type CreateConnectorFn,
  useConnect,
  useConnection,
  useConnections,
  useDisconnect,
  useConnectors,
} from "wagmi";
import type { ConnectErrorType } from "wagmi/actions";
import { RoninButtons } from "./buttons/RoninButtons";
import { OtherWalletsButton } from "./buttons/OtherWalletsButton";
import { InjectedProviderButtons } from "./buttons/InjectedProviderButtons";
import { MetaMaskButton } from "./buttons/MetaMaskButton";
import { CoinbaseButton } from "./buttons/CoinbaseButton";
import { RoninButton } from "./buttons/RoninButton";
import { SequenceButton } from "./buttons/SequenceButton";
import { WalletConnectButton } from "./buttons/WalletConnectButton";
import { SUNNYSIDE } from "assets/sunnyside";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { Context as AuthContext } from "features/auth/lib/Provider";
import { GoogleButton } from "features/auth/components/buttons/GoogleButton";
import { EmailButton } from "features/auth/components/buttons/EmailButton";
import { EmailLogin } from "features/auth/components/EmailLogin";
import { Loading } from "features/auth/components";
import { CONFIG } from "lib/config";
import { trackVisit } from "lib/analytics/visitor";
import { WechatButton } from "features/auth/components/buttons/WechatButton";
import { SignMessage } from "./SignMessage";
import { FarcasterButton } from "./buttons/FarcasterButton";
import walletIcon from "assets/icons/wallet.png";
import { Label } from "components/ui/Label";

const CONTENT_HEIGHT = 365;

const ConnectingToWallet: React.FC<{ disconnect: () => void }> = ({
  disconnect,
}) => {
  const { t } = useAppTranslation();

  return (
    <div>
      <div className="px-2 mb-3 mt-1">
        <p className="text-sm">{t("walletWall.pleaseAcceptConnection")}</p>
      </div>
      <Button onClick={disconnect}>{t("walletWall.tryAnotherWallet")}</Button>
    </div>
  );
};

const ConnectErrorMessage: React.FC<{
  error: ConnectErrorType;
}> = ({ error }) => {
  const { t } = useAppTranslation();

  switch (error.name) {
    case "ConnectorAlreadyConnectedError":
      return (
        <div className="px-2 mt-2 mb-3">
          {t("walletWall.connectError.alreadyConnected")}
        </div>
      );
    case "UserRejectedRequestError":
      return (
        <div className="px-2 mt-2 mb-3">
          {t("walletWall.connectError.userRejectedRequest")}
        </div>
      );
    case "ResourceUnavailableRpcError":
      return (
        <div className="px-2 mt-2 mb-3">
          {t("walletWall.connectError.resourceUnavailable")}
        </div>
      );
    case "WagmiCoreError":
      return <div className="px-2 mt-2 mb-3">{error.message}</div>;
    default:
      return <div className="px-2 mt-2 mb-3">{error.message}</div>;
  }
};

const ConnectError: React.FC<{
  error: ConnectErrorType;
  disconnect: () => void;
}> = ({ error, disconnect }) => {
  const { t } = useAppTranslation();

  return (
    <div>
      <ConnectErrorMessage error={error} />
      <div>
        <Button onClick={() => disconnect()}>
          {t("walletWall.tryAnotherWallet")}
        </Button>
      </div>
    </div>
  );
};

const BackHeader: React.FC<{
  onClick: () => void;
}> = ({ onClick }) => {
  const { t } = useAppTranslation();

  return (
    <div className="flex items-center mb-2 cursor-pointer " onClick={onClick}>
      <img
        src={SUNNYSIDE.icons.arrow_left}
        className="mr-2"
        style={{
          width: `${PIXEL_SCALE * 8}px`,
        }}
      />
      <span className="text-sm">{t("back")}</span>
    </div>
  );
};

const displayUriListener = (uri: string) => {
  window.open(`roninwallet://wc?uri=${encodeURIComponent(uri)}`, "_self");
};

export const WalletWall: React.FC<{
  header?: React.ReactNode;
  screen?: "signin" | "signup" | "walletWall";
  onSignMessage:
    | (({ address, signature }: { address: string; signature: string }) => void)
    | null;
}> = ({ header, screen = "walletWall", onSignMessage }) => {
  const { authService } = useContext(AuthContext);
  const { t } = useAppTranslation();

  const [page, setPage] = useState<"home" | "other" | "ronin" | "email">(
    "home",
  );
  const [showLoading, setShowLoading] = useState(false);
  const [hasClickedWallet, setHasClickedWallet] = useState(false);
  const [deprecatedLogin, setDeprecatedLogin] = useState<"wechat" | null>(null);

  const { isConnecting, isConnected } = useConnection();
  const { mutateAsync: asyncConnect, reset, error, isError } = useConnect();
  const { mutateAsync: asyncDisconnect } = useDisconnect();
  const connections = useConnections();
  const connectors = useConnectors();

  /** Custom code for the WalletConnect deep link used by the Ronin wallet */
  const walletConnectConnector = connectors.filter(
    ({ id }) => id === "walletConnect",
  )[0];

  const [provider, setProvider] = useState<unknown>(null);
  useEffect(() => {
    (async () => {
      if (!walletConnectConnector) return;
      await walletConnectConnector
        .getProvider()
        .then((provider) => setProvider(provider));
    })();
  }, [walletConnectConnector]);

  const setRoninDeepLink = (isOn: boolean) => {
    if (isOn && isMobile) {
      provider && (provider as any).once("display_uri", displayUriListener);
    }

    if (!isOn) {
      provider &&
        (provider as any).removeListener("display_uri", displayUriListener);
    }
  };

  const isPWA = useIsPWA();
  const isMobilePWA = isMobile && isPWA;
  const isLoginScreen = screen === "signin" || screen === "signup";
  const showWechat = !isMobile && screen !== "signup";
  // New players are steered to Google or email: on the signup screen every
  // wallet sits behind "Show More".
  const hideWallets = screen === "signup";
  /** The page the wallets are listed on. */
  const walletsPage = hideWallets ? "other" : "home";

  const deprecatedLoginTitle = deprecatedLogin === "wechat" ? "WeChat" : "";

  const openDiscord = () => {
    window.open(
      "https://discord.gg/sunflowerland",
      "_blank",
      "noopener,noreferrer",
    );
  };

  const onConnect = async (connector: Connector | CreateConnectorFn) => {
    setHasClickedWallet(true);
    if (isLoginScreen) trackVisit("method_chosen", "wallet");
    // Disconnect first
    await onDisconnect();
    // Connect
    await asyncConnect({ connector });
  };

  const onEmail = () => {
    trackVisit("method_chosen", "email");
    setPage("email");
  };

  const onDisconnect = async () => {
    await asyncDisconnect();
    for (const connection of connections) {
      await asyncDisconnect({ connector: connection.connector });
    }
  };

  if (showLoading) {
    return <Loading />;
  }

  if (isConnecting) {
    return <ConnectingToWallet disconnect={onDisconnect} />;
  }

  if (isError) {
    return <ConnectError error={error} disconnect={reset} />;
  }

  if (isConnected && onSignMessage && (!isLoginScreen || hasClickedWallet)) {
    return (
      <SignMessage onSignMessage={onSignMessage} onDisconnect={onDisconnect} />
    );
  }

  if (page === "email" && isLoginScreen) {
    return (
      <EmailLogin
        screen={screen}
        header={<BackHeader onClick={() => setPage("home")} />}
      />
    );
  }

  if (isMobilePWA) {
    const pwaWallets = (
      <>
        <InjectedProviderButtons onConnect={onConnect} />
        <MetaMaskButton onConnect={onConnect} />
        <CoinbaseButton onConnect={onConnect} />
        <FarcasterButton onConnect={onConnect} />
        <RoninButtons
          onConnect={(connector) => {
            setRoninDeepLink(true);
            onConnect(connector);
          }}
        />
      </>
    );

    return (
      <div
        className="overflow-y-auto scrollable pt-1"
        style={{ maxHeight: CONTENT_HEIGHT }}
      >
        <>
          <Modal
            show={!!deprecatedLogin}
            onHide={() => setDeprecatedLogin(null)}
          >
            <Panel className="sm:w-4/5 m-auto">
              <div className="p-2 space-y-2">
                <p className="text-sm">
                  {t("description.fslWechatDeprecation", {
                    // Some languages still reference {{date}}
                    date: "December 2025",
                    title: deprecatedLoginTitle,
                  })}
                </p>
              </div>
              <div className="flex justify-content-around mt-2 space-x-1">
                <Button onClick={openDiscord}>
                  {t("error.contactSupport")}
                </Button>
                <Button onClick={() => setDeprecatedLogin(null)}>
                  {t("ok")}
                </Button>
              </div>
            </Panel>
          </Modal>
          {header}

          {page === "home" && (
            <>
              {isLoginScreen && (
                <>
                  <BackHeader
                    onClick={() => authService.send({ type: "BACK" })}
                  />
                  <GoogleButton
                    onClick={() => {
                      trackVisit("method_chosen", "google");
                      setShowLoading(true);
                      window.location.href = `${CONFIG.API_URL}/google/authorize`;
                    }}
                  />
                  <EmailButton onClick={onEmail} />
                </>
              )}
              {!hideWallets && pwaWallets}

              <OtherWalletsButton
                onClick={() => setPage("other")}
                title={t("walletWall.showMore")}
              />
            </>
          )}

          {page === "other" && (
            <>
              {isLoginScreen && <BackHeader onClick={() => setPage("home")} />}
              {hideWallets && pwaWallets}
              <WalletConnectButton
                onConnect={(connector) => {
                  setRoninDeepLink(false);
                  onConnect(connector);
                }}
              />
              <SequenceButton onConnect={onConnect} />
              <OtherWalletsButton
                onClick={() => setPage("home")}
                title={t("walletWall.showLess")}
              />
            </>
          )}
        </>
      </div>
    );
  }

  const wallets = (
    <>
      <InjectedProviderButtons onConnect={onConnect} />
      <MetaMaskButton onConnect={onConnect} />
      <CoinbaseButton onConnect={onConnect} />
      <RoninButton onClick={() => setPage("ronin")} />
    </>
  );

  return (
    <div
      className="overflow-y-auto scrollable"
      style={{ maxHeight: CONTENT_HEIGHT }}
    >
      <>
        <Modal show={!!deprecatedLogin} onHide={() => setDeprecatedLogin(null)}>
          <Panel className="sm:w-4/5 m-auto">
            <Label type="default" icon={walletIcon} className="ml-2">
              {t("description.loginUnavailable")}
            </Label>
            <div className="p-2 space-y-2">
              <p className="text-xs">
                {t("description.fslWechatDeprecation", {
                  // Some languages still reference {{date}}
                  date: "December 2025",
                  title: deprecatedLoginTitle,
                })}
              </p>
              <p className="text-xs">
                {t("description.fslWEchatDeprecationDescription")}
              </p>
            </div>
            <div className="flex justify-content-around mt-2 space-x-1">
              <Button onClick={openDiscord}>{t("error.contactSupport")}</Button>
              <Button onClick={() => setDeprecatedLogin(null)}>
                {t("ok")}
              </Button>
            </div>
          </Panel>
        </Modal>
        {header}

        {page === "home" && (
          <>
            {isLoginScreen && (
              <>
                <BackHeader
                  onClick={() => authService.send({ type: "BACK" })}
                />
                <GoogleButton
                  onClick={() => {
                    trackVisit("method_chosen", "google");
                    setShowLoading(true);
                    window.location.href = `${CONFIG.API_URL}/google/authorize`;
                  }}
                />
                <EmailButton onClick={onEmail} />
              </>
            )}

            {!hideWallets && wallets}
            <OtherWalletsButton
              onClick={() => setPage("other")}
              title={t("walletWall.showMore")}
            />
          </>
        )}

        {page === "other" && (
          <>
            {isLoginScreen && <BackHeader onClick={() => setPage("home")} />}
            {hideWallets && wallets}
            <WalletConnectButton
              onConnect={(connector) => {
                setRoninDeepLink(false);
                onConnect(connector);
              }}
            />
            <SequenceButton onConnect={onConnect} />
            {showWechat && (
              <WechatButton
                onClick={() => {
                  setDeprecatedLogin("wechat");
                }}
              />
            )}
            <OtherWalletsButton
              onClick={() => setPage("home")}
              title={t("walletWall.showLess")}
            />
          </>
        )}

        {page === "ronin" && (
          <>
            {isLoginScreen && (
              <BackHeader onClick={() => setPage(walletsPage)} />
            )}
            <RoninButtons
              onConnect={(connector) => {
                setRoninDeepLink(true);
                onConnect(connector);
              }}
            />
            <OtherWalletsButton
              onClick={() => setPage(walletsPage)}
              title={t("walletWall.showLess")}
            />
          </>
        )}
      </>
    </div>
  );
};
