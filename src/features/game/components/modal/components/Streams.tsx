import React from "react";
import { CloseButtonPanel } from "../../CloseablePanel";
import { NPC_WEARABLES } from "lib/npcs";
import { Label } from "components/ui/Label";
import { SUNNYSIDE } from "assets/sunnyside";
import { Button } from "components/ui/Button";
import { useAppTranslation } from "lib/i18n/useAppTranslations";

type StreamSchedule = {
  day: number; // 0 = Sunday, 1 = Monday, etc. (UTC)
  hour: number; // UTC
  minute: number; // UTC
};

type StreamConfig = {
  day: number;
  startHour: number;
  startMinute: number;
  durationMinutes: number;
  notifyMinutesBefore: number;
  /** If set, stream only runs every N weeks (e.g. 2 = bi-weekly). */
  intervalWeeks?: number;
  /** YYYY-MM-DD: first stream date (used with intervalWeeks to determine "on" weeks). */
  anchorDate?: string;
};

const NO_STREAM_DATES = [
  "2025-04-25", // ANZAC Day
  "2025-12-26", // Boxing Day
];

/** All stream times are UTC, so they stay at the same time all year. */
export const STREAMS_CONFIG = {
  /** Discord dev chat: every second Wednesday at 04:30 UTC. */
  wednesday: {
    day: 3,
    startHour: 4,
    startMinute: 30,
    durationMinutes: 60,
    notifyMinutesBefore: 10,
    intervalWeeks: 2,
    anchorDate: "2026-02-18",
  } as StreamConfig,
  /** Twitch stream: every second Friday at 01:00 UTC, from 18 Dec 2026. */
  friday: {
    day: 5,
    startHour: 1,
    startMinute: 0,
    durationMinutes: 60,
    notifyMinutesBefore: 15,
    intervalWeeks: 2,
    anchorDate: "2026-12-18",
  } as StreamConfig,
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Get YYYY-MM-DD (UTC) for a timestamp. */
function getUtcDateString(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** True if this stream date (YYYY-MM-DD) falls on an "on" week for bi-weekly. */
function isOnIntervalWeek(
  streamDateStr: string,
  anchorDate: string,
  intervalWeeks: number,
): boolean {
  const [ay, am, ad] = anchorDate.split("-").map(Number);
  const [sy, sm, sd] = streamDateStr.split("-").map(Number);
  const anchorDays = Date.UTC(ay, am - 1, ad) / DAY_MS;
  const streamDays = Date.UTC(sy, sm - 1, sd) / DAY_MS;
  const weeksSince = Math.floor((streamDays - anchorDays) / 7);
  return weeksSince >= 0 && weeksSince % intervalWeeks === 0;
}

type GetNextStreamTimeOptions = {
  intervalWeeks?: number;
  anchorDate?: string;
  now?: number;
};

/** Schedule times are UTC. */
export const getNextStreamTime = (
  schedule: StreamSchedule,
  options?: GetNextStreamTimeOptions,
): { startTime: number; isOngoing: boolean } => {
  const { intervalWeeks = 1, anchorDate, now = Date.now() } = options ?? {};

  const today = new Date(now);
  const todayNumber = Math.floor(now / DAY_MS);
  const startOfDay = (dayNumber: number) =>
    dayNumber * DAY_MS + (schedule.hour * 60 + schedule.minute) * 60000;

  const isOnWeek = (dayNumber: number) => {
    const dateStr = getUtcDateString(dayNumber * DAY_MS);
    if (NO_STREAM_DATES.includes(dateStr)) return false;
    if (!anchorDate || intervalWeeks === 1) return true;
    return isOnIntervalWeek(dateStr, anchorDate, intervalWeeks);
  };

  let daysUntilStream = (schedule.day - today.getUTCDay() + 7) % 7;

  if (daysUntilStream === 0) {
    const minutesSinceStart =
      (today.getUTCHours() - schedule.hour) * 60 +
      (today.getUTCMinutes() - schedule.minute);

    if (minutesSinceStart >= 0 && minutesSinceStart < 60) {
      const onWeek =
        !anchorDate ||
        intervalWeeks === 1 ||
        isOnIntervalWeek(getUtcDateString(now), anchorDate, intervalWeeks);
      if (onWeek) {
        return { startTime: startOfDay(todayNumber), isOngoing: true };
      }
    }

    // Today's stream has already started (or is on an off week)
    if (minutesSinceStart >= 0) daysUntilStream = 7;
  }

  let streamDayNumber = todayNumber + daysUntilStream;
  while (!isOnWeek(streamDayNumber)) {
    streamDayNumber += 7;
  }

  return { startTime: startOfDay(streamDayNumber), isOngoing: false };
};

export type StreamNotification = {
  startAt: number;
  endAt: number;
  notifyAt: number;
};

export function getStream(): StreamNotification | null {
  let nextStream: StreamNotification | null = null;
  let nextStreamTime = Infinity;
  let ongoingStream: StreamNotification | null = null;

  for (const stream of Object.values(STREAMS_CONFIG)) {
    const { startTime, isOngoing } = getNextStreamTime(
      {
        day: stream.day,
        hour: stream.startHour,
        minute: stream.startMinute,
      },
      {
        intervalWeeks: stream.intervalWeeks,
        anchorDate: stream.anchorDate,
      },
    );

    if (isOngoing) {
      ongoingStream = {
        startAt: startTime,
        endAt: startTime + stream.durationMinutes * 60 * 1000,
        notifyAt: startTime - stream.notifyMinutesBefore * 60 * 1000,
      };
      return ongoingStream;
    }

    if (startTime < nextStreamTime) {
      nextStreamTime = startTime;
      nextStream = {
        startAt: nextStreamTime,
        endAt: nextStreamTime + stream.durationMinutes * 60 * 1000,
        notifyAt: nextStreamTime - stream.notifyMinutesBefore * 60 * 1000,
      };
    }
  }

  return nextStream;
}

export const StreamsContent: React.FC = () => {
  const { t } = useAppTranslation();
  const { startTime: wednesdayStream, isOngoing: wednesdayOngoing } =
    getNextStreamTime(
      {
        day: STREAMS_CONFIG.wednesday.day,
        hour: STREAMS_CONFIG.wednesday.startHour,
        minute: STREAMS_CONFIG.wednesday.startMinute,
      },
      {
        intervalWeeks: STREAMS_CONFIG.wednesday.intervalWeeks,
        anchorDate: STREAMS_CONFIG.wednesday.anchorDate,
      },
    );
  const { startTime: fridayStream, isOngoing: fridayOngoing } =
    getNextStreamTime(
      {
        day: STREAMS_CONFIG.friday.day,
        hour: STREAMS_CONFIG.friday.startHour,
        minute: STREAMS_CONFIG.friday.startMinute,
      },
      {
        intervalWeeks: STREAMS_CONFIG.friday.intervalWeeks,
        anchorDate: STREAMS_CONFIG.friday.anchorDate,
      },
    );
  const timeOptions: Intl.DateTimeFormatOptions = {
    year: "numeric",
    month: "long",
    day: "2-digit",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hour12: false,
  };
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  return (
    <>
      <div className="p-2">
        <p className="text-xs mb-2">{t("streams.description")}</p>
        <section className="flex flex-col gap-1">
          <Label
            type="info"
            secondaryIcon={SUNNYSIDE.icons.stopwatch}
            className="mb-1"
          >
            {t("current.timezone", {
              timeZone,
            })}
          </Label>
          {(wednesdayOngoing || fridayOngoing) && (
            <Label
              type="success"
              icon={SUNNYSIDE.icons.stopwatch}
              className="mb-1"
            >
              {t(`streams.${wednesdayOngoing ? "thursday" : "friday"}.ongoing`)}
            </Label>
          )}
          <Label
            type="transparent"
            icon={SUNNYSIDE.icons.stopwatch}
            className="mb-2 ml-2"
          >
            {`${t("streams.discord")} - ${new Date(
              wednesdayStream,
            ).toLocaleString("en-AU", timeOptions)}`}
          </Label>
          <Label
            type="transparent"
            icon={SUNNYSIDE.icons.stopwatch}
            className="mb-2 ml-2"
          >
            {`${t("streams.twitch")} - ${new Date(fridayStream).toLocaleString(
              "en-AU",
              timeOptions,
            )}`}
          </Label>
        </section>
      </div>
      <div className="flex">
        <Button
          className="mr-1"
          onClick={() =>
            window.open("https://www.twitch.tv/0xsunflowerstudios", "_blank")
          }
        >
          {t("streams.twitch")}
        </Button>
        <Button
          onClick={() =>
            window.open("https://discord.gg/sunflowerland", "_blank")
          }
        >
          {t("streams.discord")}
        </Button>
      </div>
    </>
  );
};

export const Streams: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { t } = useAppTranslation();

  return (
    <CloseButtonPanel
      bumpkinParts={NPC_WEARABLES.streamer}
      onClose={onClose}
      title={t("streams.title")}
    >
      <StreamsContent />
    </CloseButtonPanel>
  );
};
