import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createActor } from "xstate";
import { CONFIG } from "lib/config";

vi.mock("lib/moonforgeTutorial", () => ({
  TUTORIAL_STEPS: ["auth", "login", "expand_to_3_land"],
  trackTutorialStep: vi.fn(),
}));
vi.mock("lib/onboardingAnalytics", () => ({
  onboardingAnalytics: { logEvent: vi.fn() },
}));
vi.mock("lib/analytics/meta", () => ({
  META_EVENT_IDS: { completeRegistration: (id: number) => `signup-${id}` },
  trackMetaEvent: vi.fn(),
}));
vi.mock("features/auth/actions/login", () => ({
  login: vi.fn(async () => ({ token: "token" })),
  decodeToken: vi.fn(() => ({ farmId: undefined })),
}));
vi.mock("features/auth/actions/signup", () => ({
  signUp: vi.fn(async () => ({ token: "new-token", farm: { id: 77 } })),
}));
vi.mock("features/auth/actions/claimFarm", () => ({ claimFarm: vi.fn() }));
vi.mock("features/auth/actions/createAccount", () => ({
  saveReferrerId: vi.fn(),
  getReferrerId: vi.fn(),
}));
vi.mock("features/auth/actions/social", () => ({
  getToken: vi.fn(() => null),
  removeJWT: vi.fn(),
  saveJWT: vi.fn(),
}));
vi.mock("features/world/ui/community/actions/portal", () => ({
  removeMinigameJWTs: vi.fn(),
}));

(CONFIG as unknown as { API_URL: string }).API_URL = "https://api.test";

const { signUp } = await import("features/auth/actions/signup");
const { trackMetaEvent } = await import("lib/analytics/meta");
const { FIRST_TOUCH_KEY } = await import("lib/analytics/attribution");
const { setConsent } = await import("lib/analytics/consent");
const { authMachine } = await import("./authMachine");

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("authMachine attribution at signup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("captures the landing touch on load, sends it with signup and mirrors CompleteRegistration", async () => {
    window.history.replaceState(
      {},
      "",
      "/?utm_source=meta&utm_medium=paid_social&sl_cid=c1&sl_aid=ad1&sl_angle=cozy&fbclid=CLICK",
    );
    setConsent(true, "banner");

    const service = createActor(
      authMachine.provide({
        actions: {
          assignToken: () => undefined,
          saveToken: () => undefined,
          setTransactionId: () => undefined,
        },
      }),
    ).start();

    // idle.entry ran captureTouch(): first touch is frozen in storage.
    const first = JSON.parse(localStorage.getItem(FIRST_TOUCH_KEY)!);
    expect(first).toMatchObject({
      utm_source: "meta",
      sl_aid: "ad1",
      sl_angle: "cozy",
      fbclid: "CLICK",
    });

    // Drive the machine straight into account creation.
    const creating = authMachine.provide({
      actions: {
        assignToken: () => undefined,
        saveToken: () => undefined,
        setTransactionId: () => undefined,
      },
    });
    service.stop();
    const svc = createActor(creating, {
      snapshot: creating.resolveState({
        value: "noAccount",
        context: { user: {} },
      }),
    }).start();
    const visitorId = "3f1c2b7e-5d4a-4c1e-9b7a-2f6d8e0a1b2c";
    document.cookie = `sl_visitor=${visitorId}; Path=/`;
    // oxlint-disable-next-line @typescript-eslint/no-explicit-any
    svc.send({ type: "CREATE_FARM", equipment: {} } as any);
    await flush();
    await flush();

    expect(signUp).toHaveBeenCalledTimes(1);
    const args = vi.mocked(signUp).mock.calls[0][0];
    expect(args.utm).toMatchObject({ source: "meta", medium: "paid_social" });
    expect(args.attribution?.first_touch).toMatchObject({
      sl_cid: "c1",
      sl_aid: "ad1",
    });
    expect(args.attribution?.consent).toBe(true);
    // Joins the anonymous visit to the new farm, which ends the tracking.
    expect(args.visitorId).toBe(visitorId);
    expect(document.cookie).toContain("sl_player=1");
    expect(trackMetaEvent).toHaveBeenCalledWith(
      "CompleteRegistration",
      "signup-77",
    );
    expect(svc.getSnapshot().value).toBe("connected");
    svc.stop();
  });
});
