import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
} from "vite-plus/test";
import { CONFIG } from "lib/config";
import { portal } from "features/world/ui/community/actions/portal";
import { loadMinigameDashboard } from "./loadMinigameDashboard";
import { getMinigameSession } from "./minigameSessionApi";

vi.mock("features/world/ui/community/actions/portal", () => ({
  portal: vi.fn(),
}));

vi.mock(import("./minigameSessionApi"), async (importOriginal) => ({
  ...(await importOriginal()),
  getMinigameSession: vi.fn(),
}));

const portalMock = portal as Mock;
const sessionMock = getMinigameSession as Mock;

const SESSION = {
  farm: { balance: "0", bumpkin: {} },
  playerEconomy: { balances: {}, generating: {}, activity: 0 },
  actions: {},
};

const rejection = (status: number) =>
  Object.assign(new Error(`Load failed (${status})`), { status });

describe("loadMinigameDashboard", () => {
  const originalApiUrl = CONFIG.API_URL;
  const creds = { userToken: "user-jwt", farmId: 1 };

  beforeAll(() => {
    CONFIG.API_URL = "https://api.example";
  });

  afterAll(() => {
    CONFIG.API_URL = originalApiUrl;
  });

  beforeEach(() => {
    portalMock.mockReset();
    sessionMock.mockReset();
  });

  it("logs in to the portal again when the cached portal token is rejected", async () => {
    portalMock
      .mockResolvedValueOnce({ token: "stale-token" })
      .mockResolvedValueOnce({ token: "new-token" });
    sessionMock
      .mockRejectedValueOnce(rejection(401))
      .mockResolvedValueOnce(SESSION);

    const result = await loadMinigameDashboard("chicken-rescue", creds);

    expect(result.ok).toBe(true);
    expect(portalMock).toHaveBeenLastCalledWith({
      portalId: "chicken-rescue",
      token: "user-jwt",
      farmId: 1,
      skipCache: true,
    });
    expect(sessionMock).toHaveBeenLastCalledWith(
      "chicken-rescue",
      "new-token",
      1,
    );
  });

  it("logs in again only once", async () => {
    portalMock.mockResolvedValue({ token: "token" });
    sessionMock.mockRejectedValue(rejection(401));

    const result = await loadMinigameDashboard("chicken-rescue", creds);

    expect(result.ok).toBe(false);
    expect(portalMock).toHaveBeenCalledTimes(2);
    expect(sessionMock).toHaveBeenCalledTimes(2);
  });

  it("does not log in again for other failures", async () => {
    portalMock.mockResolvedValue({ token: "token" });
    sessionMock.mockRejectedValue(rejection(500));

    const result = await loadMinigameDashboard("chicken-rescue", creds);

    expect(result.ok).toBe(false);
    expect(portalMock).toHaveBeenCalledTimes(1);
  });
});
