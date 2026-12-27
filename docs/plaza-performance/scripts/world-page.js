/**
 * Page-side half of the world rig (world-rig.js). Passed to Playwright's
 * addInitScript AFTER the farm rig's rig-page.js, so it runs before any app
 * script on every load and has to be self-contained.
 *
 * - Points the farm rig's hooks at the world: rig-page.js reads
 *   `window.__farmGame` / `window.__farmScene`; here they return the art-mode
 *   build's `window.__worldGame` / `window.__worldScene`.
 * - Mutes the game (both settings) before the app reads them.
 * - Installs `window.__worldRig`: player counts, sprite-sheet requests, and a
 *   100 ms watcher that timestamps when the scene, the crowd, every player
 *   and every player's sheet first appear.
 */
module.exports = function worldRigInit() {
  if (window.top !== window) return;
  if (window.__worldRig) return;

  try {
    localStorage.setItem("settings.audioMuted", "true");
    localStorage.setItem("settings.musicPaused", "true");
  } catch (e) {
    // storage unavailable
  }

  // The farm rig's snapshot, frame recorder and boot sampler read these.
  // The setters swallow writes so the farm engine (if it ever mounts) cannot
  // throw on assignment in strict mode.
  Object.defineProperty(window, "__farmGame", {
    configurable: true,
    get: () => window.__worldGame,
    set: () => undefined,
  });
  Object.defineProperty(window, "__farmScene", {
    configurable: true,
    get: () => window.__worldScene,
    set: () => undefined,
  });

  const W = (window.__worldRig = {});

  /** Players the scene holds, and how many have their real sprite sheet. */
  W.players = () => {
    const scene = window.__worldScene;
    const crowd = window.__worldCrowd;
    const out = {
      scene: scene ? scene.scene.key : null,
      crowdScene: crowd ? crowd.crowdScene : null,
      crowdTotal: crowd ? crowd.crowdSize : null,
      expected: 0,
      entities: 0,
      ready: 0,
      visible: 0,
      inCameraView: 0,
      fullDetail: 0,
      namesDrawn: 0,
      pets: 0,
      loaderBusy: false,
      cameraZoom: null,
      userZoom: null,
    };
    if (!scene || !scene.playerEntities) return out;
    out.cameraZoom = scene.cameras.main.zoom;
    out.userZoom = scene.userZoom === undefined ? null : scene.userZoom;
    out.expected =
      crowd && crowd.crowdScene === out.scene ? crowd.crowdSize : 0;
    out.loaderBusy = !!(scene.load && scene.load.isLoading());
    const view = scene.cameras.main.worldView;
    const entities = Object.values(scene.playerEntities);
    out.entities = entities.length;
    for (const entity of entities) {
      if (entity.ready) out.ready++;
      if (entity.visible) out.visible++;
      if (entity.visible && entity.hasFullDetail) out.fullDetail++;
      const nameTag = entity.getByName && entity.getByName("nameTag");
      if (entity.visible && nameTag && nameTag.visible && nameTag.alpha > 0)
        out.namesDrawn++;
      if (
        entity.x >= view.x &&
        entity.x <= view.x + view.width &&
        entity.y >= view.y &&
        entity.y <= view.y + view.height
      )
        out.inCameraView++;
    }
    out.pets = scene.pets ? Object.keys(scene.pets).length : 0;
    return out;
  };

  /** Where the local player is (world px), for the walk scenario. */
  W.localPlayer = () => {
    const scene = window.__worldScene;
    const player = scene && scene.currentPlayer;
    return player ? { x: player.x, y: player.y } : null;
  };

  /** Sprite-sheet requests seen so far (Resource Timing). */
  W.sheets = () => {
    const entries = performance.getEntriesByType("resource");
    const pick = (test) => {
      const list = entries.filter((entry) => test(entry.name));
      const durations = list.map((e) => e.duration).sort((a, b) => a - b);
      return {
        requests: list.length,
        transferMb:
          Math.round(
            (list.reduce((sum, e) => sum + (e.transferSize || 0), 0) /
              1048576) *
              1000,
          ) / 1000,
        decodedMb:
          Math.round(
            (list.reduce((sum, e) => sum + (e.decodedBodySize || 0), 0) /
              1048576) *
              1000,
          ) / 1000,
        firstStartMs: list.length
          ? Math.round(Math.min(...list.map((e) => e.startTime)))
          : null,
        lastEndMs: list.length
          ? Math.round(Math.max(...list.map((e) => e.responseEnd)))
          : null,
        durationP50Ms: durations.length
          ? Math.round(durations[Math.floor(durations.length / 2)])
          : null,
        durationMaxMs: durations.length
          ? Math.round(durations[durations.length - 1])
          : null,
      };
    };
    return {
      bumpkin: pick((url) => url.includes("/animate/")),
      pet: pick((url) => /\/sheets\/\d+\.webp/.test(url)),
      all: pick(() => true),
    };
  };

  // ------------------------------------------------- join / switch watcher
  let timer = null;
  W.marks = {};
  const mark = (name, at) => {
    if (W.marks[name] === undefined) W.marks[name] = Math.round(at - W.start);
  };
  const poll = () => {
    try {
      const now = performance.now();
      const scene = window.__worldScene;
      const crowd = window.__worldCrowd;
      if (scene && scene.scene.key === W.target) {
        mark("sceneMs", now);
        // Only a crowd added during this watch counts (not on a switch back).
        if (
          crowd &&
          crowd.spawnedAt !== undefined &&
          crowd.spawnedAt >= W.start
        )
          mark("crowdSpawnedMs", crowd.spawnedAt);
        const p = W.players();
        W.last = p;
        if (p.expected > 0 && p.entities >= p.expected)
          mark("allPlayersMs", now);
        if (p.expected > 0 && p.ready >= p.expected) mark("allSheetsMs", now);
        if (p.expected > 0 && p.ready >= Math.ceil(p.expected * 0.9))
          mark("sheets90pctMs", now);
        if (!p.loaderBusy && W.marks.allPlayersMs !== undefined)
          mark("loaderIdleAfterPlayersMs", now);
      }
    } catch (e) {
      W.watchError = String(e);
    }
  };
  /** Timestamp, from now, when `target` and its crowd are fully loaded. */
  W.startWatch = (target) => {
    W.stopWatch();
    W.target = target;
    W.marks = {};
    W.start = performance.now();
    timer = setInterval(poll, 100);
  };
  W.stopWatch = () => {
    if (timer) clearInterval(timer);
    timer = null;
    return W.marks;
  };
  // Boot: watch from navigation start (performance.now() = 0) for the scene
  // in the hash.
  W.startWatch(
    ((/#\/world\/([a-z_]+)/.exec(location.hash) || [])[1] || "plaza").trim(),
  );
  W.start = 0;
};
