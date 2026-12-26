const LOCAL_STORAGE_KEY = "settings.wanderingFarmHands";

export function cacheWanderingFarmHandsSetting(show: boolean) {
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(show));
}

/** Whether placed farm hands wander the farm. On unless turned off. */
export function getWanderingFarmHandsSetting(): boolean {
  const cached = localStorage.getItem(LOCAL_STORAGE_KEY);

  return cached ? JSON.parse(cached) : true;
}
