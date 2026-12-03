import { useEffect, useState } from "react";

/**
 * Player volume settings, from 0 (silent) to 1 (the game's normal mix).
 * Each sound keeps its own mix level; these scale everything in their group.
 */
export type VolumeSetting = "music" | "effects";

const LOCAL_STORAGE_KEYS: Record<VolumeSetting, string> = {
  music: "settings.musicVolume",
  effects: "settings.effectsVolume",
};

export const AUDIO_VOLUME_EVENT = "audioVolumeChanged";

export type AudioVolumeEventDetail = { setting: VolumeSetting; value: number };

const clampVolume = (value: number) =>
  Number.isFinite(value) ? Math.min(Math.max(value, 0), 1) : 1;

// The latest volumes this session, so a failed save doesn't lose them
const sessionVolumes: Partial<Record<VolumeSetting, number>> = {};

export function getVolumeSetting(setting: VolumeSetting): number {
  const sessionVolume = sessionVolumes[setting];
  if (sessionVolume !== undefined) return sessionVolume;

  try {
    const cached = localStorage.getItem(LOCAL_STORAGE_KEYS[setting]);
    if (cached === null) return 1;

    return clampVolume(Number(cached));
  } catch {
    return 1;
  }
}

export function cacheVolumeSetting(setting: VolumeSetting, value: number) {
  const volume = clampVolume(value);
  sessionVolumes[setting] = volume;
  try {
    localStorage.setItem(LOCAL_STORAGE_KEYS[setting], String(volume));
  } catch {
    // Storage can be full or blocked: still apply the volume for this session
  }
  window.dispatchEvent(
    new CustomEvent<AudioVolumeEventDetail>(AUDIO_VOLUME_EVENT, {
      detail: { setting, value: volume },
    }),
  );
}

export const useAudioVolume = (setting: VolumeSetting) => {
  const [volume, setVolumeState] = useState(() => getVolumeSetting(setting));

  const setVolume = (value: number) => {
    setVolumeState(clampVolume(value));
    cacheVolumeSetting(setting, value);
  };

  useEffect(() => {
    const handleVolumeChange = (event: CustomEvent<AudioVolumeEventDetail>) => {
      if (event.detail.setting === setting) setVolumeState(event.detail.value);
    };

    window.addEventListener(AUDIO_VOLUME_EVENT as any, handleVolumeChange);

    return () => {
      window.removeEventListener(AUDIO_VOLUME_EVENT as any, handleVolumeChange);
    };
  }, [setting]);

  return { volume, setVolume };
};
