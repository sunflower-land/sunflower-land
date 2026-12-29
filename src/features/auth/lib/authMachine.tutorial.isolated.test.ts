import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createActor, fromPromise } from "xstate";
import { CONFIG } from "lib/config";

vi.mock("lib/moonforgeTutorial", () => ({
  TUTORIAL_STEPS: ["auth", "login", "expand_to_3_land"],
  trackTutorialStep: vi.fn(),
}));

vi.mock("lib/onboardingAnalytics", () => ({
  onboardingAnalytics: { logEvent: vi.fn() },
}));

// Only the auth transitions are under test here, so the wallet/network layer
// is stubbed out.
vi.mock("features/auth/actions/login", () => ({
  login: vi.fn(async () => ({ token: "token" })),
  decodeToken: vi.fn(() => ({ farmId: 1 })),
}));
vi.mock("features/auth/actions/signup", () => ({ signUp: vi.fn() }));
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

// ART_MODE (no API_URL) short-circuits the machine straight to `connected`,
// making the welcome -> authorising flow unreachable. It is read once at
// module load, so this must happen before authMachine is imported.
(CONFIG as unknown as { API_URL: string }).API_URL = "https://api.test";

const { trackTutorialStep } = await import("lib/moonforgeTutorial");
const { authMachine } = await import("./authMachine");

/**
 * `tutorial_step_completed` used to fire on the SIGN_IN / SIGNUP transitions -
 * i.e. the instant the button was pressed, before any wallet connected or any
 * account existed. Every abandoned or failed auth attempt counted as a
 * completed tutorial step, inflating every rate downstream of it.
 */
describe("authMachine tutorial instrumentation", () => {
  const CONNECTED = {
    type: "CONNECTED",
    address: "0x0",
    signature: "0x0",
  } as const;

  const startAtWelcome = (
    loginResult: () => Promise<{ token: string | null }>,
  ) =>
    createActor(
      authMachine.provide({
        actors: { login: fromPromise(loginResult) },
        actions: { assignToken: () => undefined, saveToken: () => undefined },
      }),
    ).start();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not report the auth step when the player merely presses sign in", () => {
    const service = startAtWelcome(async () => ({ token: "token" }));

    expect(service.getSnapshot().value).toBe("welcome");

    service.send({ type: "SIGN_IN" });

    expect(service.getSnapshot().value).toBe("signIn");
    expect(trackTutorialStep).not.toHaveBeenCalled();

    service.stop();
  });

  it("reports the auth step once a token actually exists", async () => {
    const service = startAtWelcome(async () => ({ token: "token" }));

    service.send({ type: "SIGN_IN" });
    service.send(CONNECTED);

    await new Promise((r) => setTimeout(r, 0));

    expect(service.getSnapshot().value).toBe("verifying");
    expect(trackTutorialStep).toHaveBeenCalledTimes(1);
    expect(trackTutorialStep).toHaveBeenCalledWith("auth", {
      method: "wallet",
    });

    service.stop();
  });

  // Authorising is not account creation. A player who authorises and then
  // abandons the farm-creation step has not created an account, so counting
  // one here would overstate the step for every abandoned signup.
  it("reports nothing for the signup branch until the account exists", async () => {
    const service = startAtWelcome(async () => ({ token: "token" }));

    service.send({ type: "SIGNUP" });
    service.send(CONNECTED);

    await new Promise((r) => setTimeout(r, 0));

    expect(trackTutorialStep).not.toHaveBeenCalled();

    service.stop();
  });

  it("reports nothing when authentication fails", async () => {
    const service = startAtWelcome(async () => {
      throw new Error("wallet refused");
    });

    service.send({ type: "SIGN_IN" });
    service.send(CONNECTED);

    await new Promise((r) => setTimeout(r, 0));

    expect(service.getSnapshot().value).toBe("unauthorised");
    expect(trackTutorialStep).not.toHaveBeenCalled();

    service.stop();
  });

  // An email login skips `authorising`: the form already holds the token.
  describe("email login", () => {
    const EMAIL_AUTHENTICATED = {
      type: "EMAIL_AUTHENTICATED",
      data: { token: "token" },
    } as const;

    it("reports the auth step for the sign in branch", () => {
      const service = startAtWelcome(async () => ({ token: "token" }));

      service.send({ type: "SIGN_IN" });
      service.send(EMAIL_AUTHENTICATED);

      expect(service.getSnapshot().value).toBe("verifying");
      expect(trackTutorialStep).toHaveBeenCalledTimes(1);
      expect(trackTutorialStep).toHaveBeenCalledWith("auth", {
        method: "wallet",
      });

      service.stop();
    });

    it("reports nothing for the signup branch until the account exists", () => {
      const service = startAtWelcome(async () => ({ token: "token" }));

      service.send({ type: "SIGNUP" });
      service.send(EMAIL_AUTHENTICATED);

      expect(service.getSnapshot().value).toBe("verifying");
      expect(trackTutorialStep).not.toHaveBeenCalled();

      service.stop();
    });
  });
});
