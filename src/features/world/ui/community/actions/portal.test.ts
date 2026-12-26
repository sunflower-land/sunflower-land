import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import { portal, saveJWT } from "./portal";
import { ERRORS } from "lib/errors";
import { getApiErrorDetail } from "lib/apiError";
import { storagePathname } from "lib/phaserPreview";

/** An unsigned JWT that jwt-decode reads, expiring in a day. */
const freshToken = (portalId: string) => {
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");

  return [
    encode({ alg: "HS256", typ: "JWT" }),
    encode({
      address: "0x1",
      userAccess: { verified: true },
      farmId: 1,
      portalId,
      exp: Math.floor(Date.now() / 1000) + 24 * 60 * 60,
    }),
    "signature",
  ].join(".");
};

// jsdom has no global Response; this is the shape apiError and portal read.
const respond = (status: number, body: unknown) => {
  const response = {
    status,
    headers: { get: () => null },
    json: async () => body,
    clone: () => response,
  };

  return response;
};

describe("portal", () => {
  const fetchMock = vi.fn();
  const originalFetch = global.fetch;
  const request = {
    portalId: "chicken-rescue",
    token: "jwt",
    farmId: 1,
    skipCache: true,
  };

  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("throws the maintenance code for a maintenance 503", async () => {
    fetchMock.mockResolvedValue(
      respond(503, { message: "Temporary maintenance" }),
    );

    await expect(portal(request)).rejects.toMatchObject({
      message: ERRORS.MAINTENANCE,
      status: 503,
    });
  });

  it("throws the unauthorized code for a 401", async () => {
    fetchMock.mockResolvedValue(respond(401, {}));

    await expect(portal(request)).rejects.toMatchObject({
      message: ERRORS.UNAUTHORIZED,
      status: 401,
    });
  });

  it("throws the portal login code with the status for other failures", async () => {
    fetchMock.mockResolvedValue(respond(500, {}));

    const error = await portal(request).catch((e) => e);

    expect(error.message).toBe(ERRORS.PORTAL_LOGIN_ERROR);
    expect(getApiErrorDetail(error)).toMatchObject({
      code: ERRORS.PORTAL_LOGIN_ERROR,
      status: 500,
      endpoint: "POST /portal/chicken-rescue/login",
    });
  });

  describe("cached tokens", () => {
    const cachedRequest = { ...request, skipCache: false };

    beforeEach(() => localStorage.clear());

    it("reuses a fresh token cached by this release", async () => {
      const token = freshToken("chicken-rescue");
      saveJWT({ token, name: "chicken-rescue" });

      expect(await portal(cachedRequest)).toEqual({ token });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("logs in again instead of reusing a token cached by an earlier release", async () => {
      const host = window.location.host.replace(/^www\./, "");
      localStorage.setItem(
        `sb_wiz.zpc.minigame.${host}-${storagePathname}`,
        JSON.stringify({ "chicken-rescue": freshToken("chicken-rescue") }),
      );
      fetchMock.mockResolvedValue(respond(200, { token: "new-token" }));

      expect(await portal(cachedRequest)).toEqual({ token: "new-token" });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});
