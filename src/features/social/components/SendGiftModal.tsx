import React, { useContext, useEffect, useState } from "react";
import { Loading } from "features/auth/components/Loading";
import { Button } from "components/ui/Button";
import { ConfirmationModal } from "components/ui/ConfirmationModal";
import { Label } from "components/ui/Label";
import { Modal } from "components/ui/Modal";
import { ButtonPanel } from "components/ui/Panel";
import { TextInput } from "components/ui/TextInput";
import { SUNNYSIDE } from "assets/sunnyside";
import giftIcon from "assets/icons/gift.png";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { ModalContext } from "features/game/components/modal/ModalProvider";
import { VIPAccess } from "features/game/components/VipAccess";
import {
  GIFT_REWARD,
  getGiftDay,
  getNextGiftAt,
} from "features/game/types/playerGifts";
import { NPCIcon } from "features/island/bumpkin/components/NPC";
import type { TranslationKeys } from "lib/i18n/dictionaries/types";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { useNow } from "lib/utils/hooks/useNow";
import { secondsToString } from "lib/utils/time";
import { playActionSound } from "lib/utils/actionSounds";
import type {
  GiftProfile,
  GiftSearchData,
  GiftsData,
} from "../actions/giftData";

type Props = {
  gifts?: GiftsData;
  loadFailed: boolean;
  /** Sending is a VIP perk: anyone else is told VIP is required when they try */
  canSend: boolean;
  /** Who to pick to begin with, when sending a gift back */
  initialFarmId?: number;
  pending: boolean;
  error?: TranslationKeys;
  onReload: () => void;
  onSend: (farmId: number) => void;
  /** Search all of your mutual followers, beyond the ones `gifts` lists */
  onSearch: (search: string) => Promise<GiftSearchData>;
  onClose: () => void;
};

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/** Wait for a pause in typing before searching the server */
const SEARCH_DELAY_MS = 300;

export const GIFT_REWARD_AIRDROP = {
  items: GIFT_REWARD.items,
  coins: GIFT_REWARD.coins,
  wearables: {},
  sfl: 0,
};

/** Search your mutual followers and send one of them today's free gift. */
export const SendGiftModal: React.FC<Props> = ({
  gifts,
  loadFailed,
  canSend,
  initialFarmId,
  pending,
  error,
  onReload,
  onSend,
  onSearch,
  onClose,
}) => {
  "use no memo";

  const { t } = useAppTranslation();
  const { openModal } = useContext(ModalContext);
  const now = useNow({ live: true, intervalMs: 60_000 });
  /** A player without VIP tried to send */
  const [vipRequired, setVipRequired] = useState(false);
  const [picked, setPicked] = useState(initialFarmId);
  const [query, setQuery] = useState("");
  /** Picked from search results, rather than the "send one back" player */
  const [pickedInSearch, setPickedInSearch] = useState(false);
  /** Who a gift picked through search is about to go to, awaiting confirmation */
  const [confirming, setConfirming] = useState<number>();
  /** Server results for a search, which cover mutuals `gifts` doesn't list */
  const [found, setFound] = useState<{ search: string; matches: number[] }>();
  /** Mutuals and profiles the server found, kept so a pick stays sendable */
  const [foundMutuals, setFoundMutuals] = useState<number[]>([]);
  const [foundProfiles, setFoundProfiles] = useState<
    Record<number, GiftProfile>
  >({});

  const search = query.trim().toLowerCase();

  useEffect(() => {
    if (!search) return;

    let cancelled = false;
    const timeout = setTimeout(() => {
      onSearch(search)
        .then(({ matches, profiles }) => {
          if (cancelled) return;
          setFound({ search, matches });
          setFoundMutuals((prev) => [...new Set([...prev, ...matches])]);
          setFoundProfiles((prev) => ({ ...prev, ...profiles }));
        })
        // The mutuals already loaded are still searched
        .catch(() => !cancelled && setFound({ search, matches: [] }));
    }, SEARCH_DELAY_MS);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
    // onSearch is a new function each render; only a new search re-runs it
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const profiles = { ...foundProfiles, ...gifts?.profiles };
  const name = (farmId: number) => profiles[farmId]?.username ?? `#${farmId}`;

  const Content = () => {
    if (loadFailed) {
      return (
        <>
          <Label type="danger">{t("gifts.error")}</Label>
          <Button onClick={onReload}>{t("reload")}</Button>
        </>
      );
    }

    if (!gifts) return <Loading />;

    const { mutuals } = gifts;
    // A gift sent yesterday no longer counts once the UTC day turns
    const sentToday =
      gifts.sentToday && getGiftDay(gifts.sentToday.sentAt) === getGiftDay(now)
        ? gifts.sentToday
        : undefined;
    const selected =
      picked !== undefined &&
      (mutuals.includes(picked) || foundMutuals.includes(picked))
        ? picked
        : undefined;

    if (sentToday) {
      return (
        <>
          <Label type="success" icon={SUNNYSIDE.icons.confirm}>
            {t("gifts.send.sent", { name: name(sentToday.to) })}
          </Label>
          <Label type="info" icon={SUNNYSIDE.icons.stopwatch}>
            {t("gifts.send.nextIn", {
              time: secondsToString((getNextGiftAt(now) - now) / 1000, {
                length: "medium",
              }),
            })}
          </Label>
          <Button onClick={onClose}>{t("close")}</Button>
        </>
      );
    }

    // Only players who follow you back can be gifted, so search just them.
    // The loaded mutuals match at once; the server adds the rest.
    const searched = found?.search === search;
    const matches = search
      ? [
          ...new Set([
            ...mutuals.filter(
              (farmId) =>
                name(farmId).toLowerCase().includes(search) ||
                String(farmId) === search.replace("#", ""),
            ),
            ...(searched ? found.matches : []),
          ]),
        ]
      : selected !== undefined
        ? [selected]
        : [];

    return (
      <>
        {mutuals.length === 0 ? (
          <p className="text-xs px-1 pb-1">{t("gifts.send.noMutuals")}</p>
        ) : (
          <>
            <TextInput
              value={query}
              icon={SUNNYSIDE.icons.search}
              placeholder={t("gifts.send.search")}
              autoFocus={initialFarmId === undefined}
              onValueChange={(value) => {
                setQuery(value);
                // Never send to someone the search no longer shows
                setPicked(undefined);
              }}
              onCancel={() => {
                setQuery("");
                setPicked(undefined);
              }}
            />
            {search && matches.length === 0 && (
              <p className="text-xs px-1 pb-1">
                {searched ? t("gifts.send.noResults") : t("loading")}
              </p>
            )}
            {matches.length > 0 && (
              <div className="flex flex-col max-h-[200px] overflow-y-auto scrollable pr-0.5">
                {matches.map((farmId) => {
                  const clothing = profiles[farmId]?.clothing;
                  // So players can spread their gifts around
                  const lastGiftedAt = gifts.lastGiftedAt?.[farmId];
                  // In gift days, since a player sends one gift a UTC day
                  const daysAgo =
                    lastGiftedAt === undefined
                      ? undefined
                      : Math.max(
                          1,
                          Math.round(
                            (Date.parse(getGiftDay(now)) -
                              Date.parse(getGiftDay(lastGiftedAt))) /
                              ONE_DAY_MS,
                          ),
                        );

                  return (
                    <ButtonPanel
                      key={farmId}
                      selected={farmId === selected}
                      className="flex items-center gap-2"
                      onClick={() => {
                        setPicked(farmId);
                        setPickedInSearch(true);
                      }}
                    >
                      {clothing ? (
                        <NPCIcon parts={clothing} />
                      ) : (
                        <img
                          src={SUNNYSIDE.icons.player}
                          className="w-6 m-1.5"
                          alt=""
                        />
                      )}
                      <span className="text-xs break-words min-w-0 flex-1">
                        {name(farmId)}
                      </span>
                      {daysAgo !== undefined && (
                        <Label type="chill" className="shrink-0">
                          {daysAgo === 1
                            ? t("gifts.send.lastGifted.yesterday")
                            : t("gifts.send.lastGifted", { count: daysAgo })}
                        </Label>
                      )}
                    </ButtonPanel>
                  );
                })}
              </div>
            )}
          </>
        )}
        {error && <Label type="danger">{t(error)}</Label>}
        {vipRequired && (
          <div className="flex pl-2">
            <VIPAccess
              isVIP={false}
              onUpgrade={() => {
                onClose();
                openModal("BUY_BANNER");
              }}
            />
          </div>
        )}
        <Button
          disabled={selected === undefined || pending || vipRequired}
          onClick={() => {
            if (selected === undefined) return;
            if (!canSend) {
              setVipRequired(true);
              playActionSound("refuse");
              return;
            }
            // "Send a gift back" already named them; a search pick is confirmed
            if (!pickedInSearch && selected === initialFarmId) {
              onSend(selected);
            } else setConfirming(selected);
          }}
        >
          <div className="flex items-center justify-center gap-1">
            <img src={giftIcon} className="h-5" alt="" />
            <span>
              {pending
                ? t("sending")
                : selected === undefined
                  ? t("gifts.send.button")
                  : t("gifts.send.buttonTo", { name: name(selected) })}
            </span>
          </div>
        </Button>
      </>
    );
  };

  if (confirming !== undefined && gifts) {
    const profile = profiles[confirming];

    return (
      <ConfirmationModal
        show
        onHide={() => setConfirming(undefined)}
        bumpkinParts={profile?.clothing}
        messages={[
          t("gifts.send.confirm", {
            name: profile?.username ?? `#${confirming}`,
          }),
        ]}
        confirmButtonLabel={t("gifts.send.button")}
        onCancel={() => setConfirming(undefined)}
        onConfirm={() => {
          setConfirming(undefined);
          onSend(confirming);
        }}
      />
    );
  }

  return (
    <Modal show onHide={onClose}>
      <CloseButtonPanel
        title={
          <div className="flex items-center gap-2">
            <img src={giftIcon} className="h-6" alt="" />
            <span>{t("gifts.send.title")}</span>
          </div>
        }
        onClose={onClose}
      >
        <div className="flex flex-col gap-1.5 p-0.5">{Content()}</div>
      </CloseButtonPanel>
    </Modal>
  );
};
