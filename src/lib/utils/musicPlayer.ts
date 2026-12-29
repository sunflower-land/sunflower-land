import {
  getNextSong,
  getPlayableSongs,
  getStartingSong,
  type PlaylistName,
  type Song,
} from "assets/songs/playlist";
import { getMusicPausedSetting } from "lib/utils/hooks/useIsMusicPaused";
import { getSongChoices, saveSongChoice } from "lib/utils/songChoices";

/**
 * The one music player. It lives outside React so the music carries on when
 * the HUD that shows its controls is swapped for another (landscaping, the
 * tent, a building interior) instead of starting again each time.
 */
let player: HTMLAudioElement | undefined;
let playlist: PlaylistName | undefined;
/** None before the music is first asked for, or with every song turned off. */
let currentSong: Song | undefined;
/** No music where there are no music controls: a visit to another farm. */
let silenced = false;
const listeners = new Set<() => void>();

/**
 * Any press or tap. A browser counts a mouse press from when it goes down but
 * a touch only once it lifts, so both ends are here.
 */
export const GESTURE_EVENTS = [
  "pointerdown",
  "pointerup",
  "touchend",
  "click",
  "keydown",
] as const;

const playableSongs = (): Song[] =>
  playlist ? getPlayableSongs(playlist, getSongChoices()) : [];

const notify = () => listeners.forEach((listener) => listener());

const load = (song: Song | undefined) => {
  currentSong = song;
  if (!player) return;

  if (!song) {
    player.pause();
    // Without its source, nothing that resumes the music can bring it back
    player.removeAttribute("src");
    player.load();
    return;
  }

  // A list of one song goes round to itself
  if (player.src === song.path) player.currentTime = 0;
  else player.src = song.path;
  resume();
};

/** Starts the music, unless the player has paused it or it is silenced. */
function resume() {
  if (silenced || !currentSong || getMusicPausedSetting()) return;
  player?.play().catch(() => undefined);
}

export const stepSong = (step: 1 | -1) => {
  if (!currentSong) return;

  load(getNextSong(playableSongs(), currentSong, step));
  notify();
};

/**
 * Turn a song on or off. The one playing is only cut short by being turned
 * off itself; the first to be turned on after silence starts at once.
 */
export const setSongIncluded = (song: Song, isIncluded: boolean) => {
  saveSongChoice(song.id, isIncluded);

  if (!currentSong) load(playableSongs()[0]);
  else if (!isIncluded && song.id === currentSong.id) {
    load(getNextSong(playableSongs(), currentSong, 1));
  }
  notify();
};

export const getMusicPlayer = (): HTMLAudioElement => {
  if (!player) {
    player = new Audio();
    // Needed to play the music through Web Audio (the volume slider)
    player.crossOrigin = "anonymous";
    player.addEventListener("ended", () => stepSong(1));
    // A HUD without the music controls cannot do this for the player
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible") player?.pause();
      else resume();
    });
    // Browsers block music until the first click or tap, so that starts it
    GESTURE_EVENTS.forEach((event) =>
      document.addEventListener(
        event,
        () => {
          if (player?.paused) resume();
        },
        { capture: true },
      ),
    );
  }

  return player;
};

/**
 * Play this playlist. Asking for the one already playing changes nothing, so
 * the song carries on where it is.
 */
export const playPlaylist = (name: PlaylistName, now: number) => {
  const audio = getMusicPlayer();
  const wasSilenced = silenced;
  silenced = false;

  if (playlist === name) {
    // Back from a visit: the song is taken up where it was left.
    if (wasSilenced && audio.paused) resume();
    return;
  }

  playlist = name;
  const playable = playableSongs();
  const carriesOn = playable.some(({ id }) => id === currentSong?.id);
  if (!carriesOn) load(getStartingSong(playable, now));
  else if (wasSilenced && audio.paused) resume();
  notify();
};

/**
 * Stop the music until a playlist is next asked for. A visit to another
 * farm has no music and no controls for it, however the visit was come to.
 */
export const silenceMusic = () => {
  silenced = true;
  player?.pause();
};

export const subscribeToSong = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const getCurrentSong = () => currentSong;
