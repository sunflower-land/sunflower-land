import { useSelector } from "@xstate/react";
import { CopyField } from "components/ui/CopyField";
import { Chip } from "components/ui/Chip";
import { Label } from "components/ui/Label";
import { Modal } from "components/ui/Modal";
import { Context, useGame } from "features/game/GameProvider";
import { ITEM_DETAILS } from "features/game/types/images";
import { CONFIG } from "lib/config";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import React, { useContext, useState } from "react";
import flowerIcon from "assets/icons/flower_token.webp";
import { SUNNYSIDE } from "assets/sunnyside";
import vipIcon from "assets/icons/vip.webp";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { NoticeboardItems } from "features/world/ui/kingdom/KingdomNoticeboard";
import chest from "assets/icons/chest.png";
import type { InventoryItemName } from "features/game/types/game";
import { getObjectEntries } from "lib/object";
import { useSound } from "lib/utils/hooks/useSound";
import clipboard from "clipboard";
import {
  FacebookIcon,
  FacebookShareButton,
  RedditIcon,
  RedditShareButton,
  TelegramIcon,
  TelegramShareButton,
  TwitterShareButton,
  WhatsappIcon,
  WhatsappShareButton,
  XIcon,
} from "react-share";
import { getReferrees } from "./actions/getReferrees";
import { VipReferralRewards } from "./VipReferralRewards";
import useSWR from "swr";
import { useAuth } from "features/auth/lib/Provider";
import { Loading } from "features/auth/components";
import { SomethingWentWrong } from "features/auth/components/SomethingWentWrong";
import classNames from "classnames";
import { getRelativeTime } from "lib/utils/time";
import { useNow } from "lib/utils/hooks/useNow";
import { onboardingAnalytics } from "lib/onboardingAnalytics";
import { playerModalManager } from "features/social/lib/playerModalManager";

interface ReferralProps {
  onHide: () => void;
}

const REFERRAL_PACKAGE: Partial<Record<InventoryItemName, number>> = {
  "Time Warp Totem": 3,
  Gem: 20,
  "Love Charm": 25,
};

export const ReferralContent: React.FC<ReferralProps> = ({ onHide }) => (
  <CloseButtonPanel onClose={onHide}>
    <ReferralInfo />
  </CloseButtonPanel>
);

const fetcher = async ([token, farmId]: readonly [string, number]) => {
  return getReferrees({ token, farmId });
};

export const Referrees: React.FC = () => {
  const { t } = useAppTranslation();
  const { authState } = useAuth();
  const { gameState } = useGame();
  const token = authState.context.user.rawToken;
  const { data, isLoading, error } = useSWR(
    token ? ([token, gameState.context.farmId] as const) : null,
    fetcher,
  );
  const now = useNow();

  if (error) return <SomethingWentWrong />;
  if (isLoading || !data) return <Loading />;

  const referrees = data.data.referrees.sort(
    (a, b) => (b.flower ?? 0) - (a.flower ?? 0),
  );
  const totalReferrees = referrees?.length ?? 0;
  // VIP count comes from the persisted game-state counter (the same source the
  // VIP milestone rewards use) so the bracketed "(X VIP)" figure here matches
  // the milestone progress, rather than the live referrees-list filter.
  const totalVIPReferrals =
    gameState.context.state.referrals?.totalVIPReferrals ?? 0;
  const totalFlower =
    referrees?.reduce((acc, referree) => acc + (referree.flower ?? 0), 0) ?? 0;

  let label = t("referral.noReferrees");
  if (totalReferrees === 1) {
    label = t("referral.singleReferree", { vipCount: totalVIPReferrals });
  } else if (totalReferrees > 1) {
    label = t("referral.multipleReferrees", {
      totalReferrees,
      vipCount: totalVIPReferrals,
    });
  }

  return (
    <div className="max-h-[500px] overflow-y-auto scrollable">
      <div className="flex justify-between items-center">
        <Label type="default">{t("referral.summary")}</Label>
        <div className="flex items-center">
          <Label
            type="vibrant"
            icon={flowerIcon}
          >{`${totalFlower} ${t("referral.flowerLabel")}`}</Label>
        </div>
      </div>
      <div className="m-2">
        <span className="text-xs">{label}</span>
      </div>

      <table className="w-full text-xs table-auto border-collapse">
        <tbody>
          {referrees.map(({ id, createdAt, username, vip, flower }, index) => (
            <tr
              key={index}
              style={{ border: "1px solid #b96f50" }}
              className={classNames("cursor-pointer", {
                "bg-[#ead4aa]": index % 2 === 0,
              })}
              onClick={() =>
                playerModalManager.open({
                  farmId: id,
                  username,
                })
              }
            >
              <td className="p-1.5 flex">
                <img
                  src={vip ? vipIcon : SUNNYSIDE.icons.player}
                  className="w-6 mr-2 object-contain"
                />
                <div>
                  <p className="text-xs">{username ?? `#${id}`}</p>
                  <p className="text-xxs">{getRelativeTime(createdAt, now)}</p>
                </div>
              </td>

              <td className="p-1.5">
                <div className="flex items-center space-x-1 justify-end">
                  <>
                    <span>{flower ?? 0}</span>
                    <img src={flowerIcon} className="h-4" />
                  </>
                </div>
              </td>
            </tr>
          ))}
          <tr>
            <td colSpan={3}>
              <div className="flex justify-center items-center">
                <p className="mb-[10px]">{t("referral.more")}</p>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
};

export const ReferralInfo: React.FC = () => {
  const { t } = useAppTranslation();
  const [showFarm, setShowFarm] = useState(false);
  const [showReferrees, setShowReferrees] = useState(false);
  const { gameService } = useContext(Context);
  const { authState } = useAuth();
  const farmId = useSelector(gameService, (state) => state.context.farmId);
  const username = useSelector(
    gameService,
    (state) => state.context.state.username,
  );

  // Same SWR key as <Referrees/>, so opening the nested modal reuses the
  // cached response instead of refetching.
  const token = authState.context.user.rawToken;
  const { data: referreesData } = useSWR(
    token ? ([token, farmId] as const) : null,
    fetcher,
  );
  const referredCount = referreesData?.data.referrees.length ?? 0;

  const gameLink =
    CONFIG.NETWORK === "mainnet"
      ? "https://sunflower-land.com/play"
      : "https://sunflower-land.com/testnet";
  const referralCode = username ?? `${farmId}`;
  const referralLink = `${gameLink}/?ref=${referralCode}`;
  const copypaste = useSound("copypaste");
  const button = useSound("button");

  const shareMessage = t("referral.share.message");

  const onShareClick = (
    method: "Reddit" | "Twitter" | "Telegram" | "Facebook" | "Whatsapp",
  ) => {
    button.play();
    // https://developers.google.com/analytics/devguides/collection/ga4/reference/events?sjid=18434190870996612736-AP&client_type=gtag#share
    onboardingAnalytics.logEvent("share", {
      method,
      content_type: "text",
      item_id: "referral_link",
    });
  };

  return (
    <div className="p-2 text-xs flex flex-col gap-2 overflow-y-auto scrollable max-h-[500px]">
      <div className="w-full relative">
        <img
          src={SUNNYSIDE.announcement.flowerBanner}
          className="w-full mb-2 rounded-sm"
        />
      </div>
      {/* Referral Link */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <Label
            type="default"
            popup={showFarm}
            onClick={() => {
              setShowFarm(true);
              setTimeout(() => {
                setShowFarm(false);
              }, 2000);
              copypaste.play();
              clipboard.copy(referralCode);
            }}
          >
            {t("noaccount.referralCodeLabel", { referralId: referralCode })}
          </Label>
          <Chip
            icon={SUNNYSIDE.icons.player}
            onClick={() => setShowReferrees(true)}
          >
            {`${referredCount} ${t("referral.referred")}`}
          </Chip>
        </div>
        <CopyField
          text={referralLink}
          copyFieldMessage={t("share.CopyReferralLink")}
        />
      </div>

      {/* Social share buttons */}
      <div className="flex items-center gap-1 flex-wrap">
        <p>{`${t("referral.share")} `}</p>
        <TwitterShareButton
          url={referralLink}
          title={shareMessage}
          hashtags={["SunflowerLand"]}
          onClick={() => onShareClick("Twitter")}
        >
          <XIcon size={32} round />
        </TwitterShareButton>
        <WhatsappShareButton
          url={referralLink}
          title={shareMessage}
          onClick={() => onShareClick("Whatsapp")}
        >
          <WhatsappIcon size={32} round />
        </WhatsappShareButton>
        <TelegramShareButton
          url={referralLink}
          title={shareMessage}
          onClick={() => onShareClick("Telegram")}
        >
          <TelegramIcon size={32} round />
        </TelegramShareButton>
        <FacebookShareButton
          url={referralLink}
          hashtag="#SunflowerLand"
          onClick={() => onShareClick("Facebook")}
        >
          <FacebookIcon size={32} round />
        </FacebookShareButton>
        <RedditShareButton
          url={referralLink}
          title={shareMessage}
          onClick={() => onShareClick("Reddit")}
        >
          <RedditIcon size={32} round />
        </RedditShareButton>
      </div>
      {/* Referral Package */}
      <div className="flex flex-col gap-2">
        <Label type="default">{t("referral.package")}</Label>
        <div className="flex flex-col gap-4">
          <NoticeboardItems
            items={[
              {
                text: t("referral.starterPackage"),
                icon: chest,
              },
              ...getObjectEntries(REFERRAL_PACKAGE).map(([key, value]) => ({
                text: `${value} ${key}${(value ?? 0) > 1 ? "s" : ""}`,
                icon: ITEM_DETAILS[key].image,
              })),
            ]}
          />
        </div>
      </div>
      {/* Referral Rewards */}
      <div className="flex flex-col gap-2">
        <Label type="warning">{t("claimReferralRewards.title")}</Label>
        <p className="p-1">{t("referral.description")}</p>
        <div className="flex flex-col gap-4">
          <NoticeboardItems
            items={[
              {
                text: t("referral.friend"),
                icon: ITEM_DETAILS["Love Charm"].image,
              },
              {
                text: t("referral.vip"),
                icon: vipIcon,
              },
              {
                text: t("referral.flower"),
                icon: flowerIcon,
              },
            ]}
          />
        </div>
      </div>

      {/* VIP Referral Milestone Rewards */}
      <VipReferralRewards />

      {/* Referred-list modal — layers on top of whatever parent modal
          contains the referral content. Kept inside ReferralInfo so the
          settings sub-menu doesn't have to plumb its own state. */}
      <Modal show={showReferrees} onHide={() => setShowReferrees(false)}>
        <CloseButtonPanel
          title={t("referral.referred")}
          onClose={() => setShowReferrees(false)}
        >
          <Referrees />
        </CloseButtonPanel>
      </Modal>
    </div>
  );
};
