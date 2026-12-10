/**
 * Which farm renderer this page load uses: the Phaser engine by default, or
 * the React DOM farm when the player picks it in Settings (localStorage
 * "phaserFarm" = "off").
 *
 * Read once, at load: switching in one tab must not swap the renderer under
 * another tab that is already open. A switch takes effect on reload.
 */
const STORAGE_KEY = "phaserFarm";

const readChoice = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
};

export const isPhaserFarm = readChoice();

/** Store the renderer for the next page load. */
export const storeFarmRenderer = (phaser: boolean) => {
  if (phaser) localStorage.removeItem(STORAGE_KEY);
  else localStorage.setItem(STORAGE_KEY, "off");
};
