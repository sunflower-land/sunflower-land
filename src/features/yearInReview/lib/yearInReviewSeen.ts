import { useSyncExternalStore } from "react";
import { YEAR_IN_REVIEW_YEAR } from "../actions/getYearInReview";

const STORAGE_KEY = `yearInReview.${YEAR_IN_REVIEW_YEAR}.seen`;
const SEEN_EVENT = "yearInReview:seen";

export const hasSeenYearInReview = () => !!localStorage.getItem(STORAGE_KEY);

export const markYearInReviewSeen = () => {
  localStorage.setItem(STORAGE_KEY, new Date().toISOString());
  window.dispatchEvent(new Event(SEEN_EVENT));
};

const subscribe = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  window.addEventListener(SEEN_EVENT, onChange);

  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(SEEN_EVENT, onChange);
  };
};

/**
 * Whether the player has already been offered their Year in Review on this
 * device. Once seen, the load-time prompt stops and the mailbox widget shows.
 */
export const useYearInReviewSeen = () =>
  useSyncExternalStore(subscribe, hasSeenYearInReview, () => false);
