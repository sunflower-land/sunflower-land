import type { TranslationKeys } from "lib/i18n/dictionaries/types";
import { formatNumber } from "lib/utils/formatNumber";
import { randomID } from "lib/utils/random";
import { SUNNYSIDE } from "assets/sunnyside";

import deliveryIcon from "assets/icons/delivery.webp";
import choresIcon from "assets/icons/chores.webp";
import tradeIcon from "assets/icons/trade.png";
import flowerIcon from "assets/icons/flower_token.webp";

import {
  getYearInReview,
  type YearInReviewStats,
} from "../actions/getYearInReview";

export type StatName = keyof Pick<
  YearInReviewStats,
  | "deliveries"
  | "choresCompleted"
  | "bountiesSold"
  | "marketplaceSales"
  | "marketplaceVolume"
  | "auctionsWon"
>;

export type StatConfig = {
  name: StatName;
  icon: string;
  label: TranslationKeys;
  description: TranslationKeys;
  /** One line of the share post, takes `{{amount}}` */
  tweet: TranslationKeys;
  decimalPlaces: number;
};

/** One page per stat, in this order */
export const STATS: StatConfig[] = [
  {
    name: "deliveries",
    icon: deliveryIcon,
    label: "yearInReview.deliveries",
    description: "yearInReview.deliveries.description",
    tweet: "yearInReview.tweet.deliveries",
    decimalPlaces: 0,
  },
  {
    name: "choresCompleted",
    icon: choresIcon,
    label: "yearInReview.chores",
    description: "yearInReview.chores.description",
    tweet: "yearInReview.tweet.chores",
    decimalPlaces: 0,
  },
  {
    name: "bountiesSold",
    icon: SUNNYSIDE.building.bountyBoard,
    label: "yearInReview.bounties",
    description: "yearInReview.bounties.description",
    tweet: "yearInReview.tweet.bounties",
    decimalPlaces: 0,
  },
  {
    name: "marketplaceSales",
    icon: tradeIcon,
    label: "yearInReview.marketplaceSales",
    description: "yearInReview.marketplaceSales.description",
    tweet: "yearInReview.tweet.marketplaceSales",
    decimalPlaces: 0,
  },
  {
    name: "marketplaceVolume",
    icon: flowerIcon,
    label: "yearInReview.marketplaceVolume",
    description: "yearInReview.marketplaceVolume.description",
    tweet: "yearInReview.tweet.marketplaceVolume",
    decimalPlaces: 2,
  },
  {
    name: "auctionsWon",
    icon: SUNNYSIDE.icons.treasure,
    label: "yearInReview.auctions",
    description: "yearInReview.auctions.description",
    tweet: "yearInReview.tweet.auctions",
    decimalPlaces: 0,
  },
];

export const formatStat = (config: StatConfig, value: number) =>
  formatNumber(value, { decimalPlaces: config.decimalPlaces });

/** Only the stats the player actually did something in this year */
export const getPlayedStats = (stats: YearInReviewStats) =>
  STATS.filter((config) => stats[config.name] > 0);

// Stats are generated once for the year, so one request per session is enough
let statsRequest: Promise<YearInReviewStats> | undefined;

export const loadYearInReview = (token: string) => {
  statsRequest ??= getYearInReview({ token, transactionId: randomID() }).catch(
    (error) => {
      // Let the next visit try again
      statsRequest = undefined;
      throw error;
    },
  );

  return statsRequest;
};
