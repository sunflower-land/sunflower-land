import { describe, expect, it } from "vite-plus/test";
import { STREAMS_CONFIG, getNextStreamTime } from "./Streams";

const wednesday = {
  schedule: {
    day: STREAMS_CONFIG.wednesday.day,
    hour: STREAMS_CONFIG.wednesday.startHour,
    minute: STREAMS_CONFIG.wednesday.startMinute,
  },
  options: {
    intervalWeeks: STREAMS_CONFIG.wednesday.intervalWeeks,
    anchorDate: STREAMS_CONFIG.wednesday.anchorDate,
  },
};

const friday = {
  schedule: {
    day: STREAMS_CONFIG.friday.day,
    hour: STREAMS_CONFIG.friday.startHour,
    minute: STREAMS_CONFIG.friday.startMinute,
  },
  options: {
    intervalWeeks: STREAMS_CONFIG.friday.intervalWeeks,
    anchorDate: STREAMS_CONFIG.friday.anchorDate,
  },
};

describe("getNextStreamTime", () => {
  describe("Wednesday Discord stream (04:30 UTC, every second week)", () => {
    it("starts at 04:30 UTC outside Sydney daylight saving", () => {
      // Wed 30 Sep 2026 is an on week and Sydney is still on AEST. The stream
      // is pinned to UTC, so it runs 04:30–05:30 UTC (not 05:30 UTC).
      const now = Date.parse("2026-09-30T05:00:00Z");

      const { startTime, isOngoing } = getNextStreamTime(wednesday.schedule, {
        ...wednesday.options,
        now,
      });

      expect(isOngoing).toBe(true);
      expect(new Date(startTime).toISOString()).toBe(
        "2026-09-30T04:30:00.000Z",
      );
    });

    it("finds the next stream once today's has ended", () => {
      // Wed 30 Sep 2026, 06:30 UTC: today's stream is over, 7 Oct is an off
      // week, so the next one is 14 Oct.
      const now = Date.parse("2026-09-30T06:30:00Z");

      const { startTime, isOngoing } = getNextStreamTime(wednesday.schedule, {
        ...wednesday.options,
        now,
      });

      expect(isOngoing).toBe(false);
      expect(new Date(startTime).toISOString()).toBe(
        "2026-10-14T04:30:00.000Z",
      );
    });

    it("skips off weeks", () => {
      // Mon 5 Oct 2026: Wed 7 Oct is an off week, so the next is 14 Oct
      const now = Date.parse("2026-10-05T00:00:00Z");

      const { startTime, isOngoing } = getNextStreamTime(wednesday.schedule, {
        ...wednesday.options,
        now,
      });

      expect(isOngoing).toBe(false);
      expect(new Date(startTime).toISOString()).toBe(
        "2026-10-14T04:30:00.000Z",
      );
    });
  });

  describe("Friday Twitch stream (01:00 UTC, every second week from 18 Dec 2026)", () => {
    it("first runs on Fri 18 Dec 2026", () => {
      // Fri 4 Dec 2026, 02:30 UTC: the old 00:00 UTC stream has ended,
      // 11 Dec is an off week, so the first 01:00 UTC stream is 18 Dec.
      const now = Date.parse("2026-12-04T02:30:00Z");

      const { startTime, isOngoing } = getNextStreamTime(friday.schedule, {
        ...friday.options,
        now,
      });

      expect(isOngoing).toBe(false);
      expect(new Date(startTime).toISOString()).toBe(
        "2026-12-18T01:00:00.000Z",
      );
    });

    it("reports the stream as ongoing during the hour after it starts", () => {
      const now = Date.parse("2026-12-18T01:30:00Z");

      const { startTime, isOngoing } = getNextStreamTime(friday.schedule, {
        ...friday.options,
        now,
      });

      expect(isOngoing).toBe(true);
      expect(new Date(startTime).toISOString()).toBe(
        "2026-12-18T01:00:00.000Z",
      );
    });

    it("stays at 01:00 UTC after Sydney leaves daylight saving", () => {
      // Sydney goes back to AEST on 4 Apr 2027. On weeks run every 14 days
      // from 18 Dec 2026: … 26 Mar, 9 Apr 2027.
      const now = Date.parse("2027-04-05T00:00:00Z");

      const { startTime } = getNextStreamTime(friday.schedule, {
        ...friday.options,
        now,
      });

      expect(new Date(startTime).toISOString()).toBe(
        "2027-04-09T01:00:00.000Z",
      );
    });
  });

  it("skips NO_STREAM_DATES", () => {
    // Mon 22 Dec 2025: Fri 26 Dec is Boxing Day, so skip to 2 Jan (11:00 UTC)
    const now = Date.parse("2025-12-22T00:00:00Z");

    const { startTime } = getNextStreamTime(
      { day: 5, hour: 11, minute: 0 },
      { now },
    );

    expect(new Date(startTime).toISOString()).toBe("2026-01-02T11:00:00.000Z");
  });
});
