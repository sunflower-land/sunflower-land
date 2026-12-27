import type { SongChoices } from "assets/songs/playlist";

const LOCAL_STORAGE_KEY = "settings.songs";

const read = (): SongChoices => {
  try {
    const saved = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) ?? "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
};

let choices: SongChoices | undefined;

/** The songs the player has turned on or off. The same object until one
 *  changes, so React can tell. */
export const getSongChoices = (): SongChoices => (choices ??= read());

export const saveSongChoice = (id: string, isIncluded: boolean) => {
  choices = { ...getSongChoices(), [id]: isIncluded };
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(choices));
  } catch {
    // Storage can be full or blocked: still apply it for this session
  }
};
