import { CONFIG } from "lib/config";
import { secureFetch } from "lib/requestToken";
import { ERRORS } from "lib/errors";

const API_URL = CONFIG.API_URL;

export const YEAR_IN_REVIEW_YEAR = 2026;

export type YearInReviewStats = {
  year: number;
  farmId: number;
  generatedAt: number;
  deliveries: number;
  marketplaceSales: number;
  /** FLOWER traded on the marketplace (bought + sold) */
  marketplaceVolume: number;
  /** Bounties + animals sold */
  bountiesSold: number;
  choresCompleted: number;
  auctionsWon: number;
};

export async function getYearInReview({
  token,
  transactionId,
}: {
  token: string;
  transactionId: string;
}): Promise<YearInReviewStats> {
  // Art mode (no API) - sample numbers so the UI can be previewed offline
  if (!API_URL) {
    return {
      year: YEAR_IN_REVIEW_YEAR,
      farmId: 1,
      generatedAt: 0,
      deliveries: 1284,
      marketplaceSales: 57,
      marketplaceVolume: 3421.75,
      bountiesSold: 212,
      choresCompleted: 168,
      auctionsWon: 3,
    };
  }

  const response = await secureFetch(
    `${API_URL}/year-in-review/${YEAR_IN_REVIEW_YEAR}`,
    {
      method: "GET",
      headers: {
        "content-type": "application/json;charset=UTF-8",
        Authorization: `Bearer ${token}`,
        "X-Transaction-ID": transactionId,
      },
    },
  );

  if (response.status === 429) {
    throw new Error(ERRORS.TOO_MANY_REQUESTS);
  }

  if (response.status >= 400) {
    throw new Error("YEAR_IN_REVIEW_SERVER_ERROR");
  }

  return await response.json();
}
