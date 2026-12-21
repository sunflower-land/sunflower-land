import React from "react";

import { SUNNYSIDE } from "assets/sunnyside";
import { Label } from "components/ui/Label";
import {
  ARCHIVE_EVENTS,
  type ArchiveEventName,
  type ArchiveEventRun,
} from "features/game/types/archiveEvents";
import { ITEM_DETAILS } from "features/game/types/images";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import type { TranslationKeys } from "lib/i18n/dictionaries/types";
import { secondsToString } from "lib/utils/time";

export const EVENT_LABELS: Record<ArchiveEventName, TranslationKeys> = {
  Christmas: "archive.event.christmas",
  Easter: "archive.event.easter",
  Halloween: "archive.event.halloween",
  "Festival of Colors": "archive.event.festivalOfColors",
  "April Fools": "archive.event.aprilFools",
};

type Props = { event: ArchiveEventRun; now: number };

/** How long is left of a running event. */
export const EventTimer: React.FC<Props> = ({ event, now }) => {
  const { t } = useAppTranslation();

  return (
    <Label type="info" icon={SUNNYSIDE.icons.stopwatch}>
      {t("archive.event.ends", {
        time: secondsToString((event.endsAt - now) / 1000, {
          length: "medium",
          removeTrailingZeros: true,
        }),
      })}
    </Label>
  );
};

/** A running event's name and how long is left of it. */
export const EventHeader: React.FC<Props> = ({ event, now }) => {
  const { t } = useAppTranslation();

  return (
    <div className="flex flex-wrap items-center justify-between gap-1 mb-1 pl-1">
      <Label
        type="default"
        icon={ITEM_DETAILS[ARCHIVE_EVENTS[event.name].icon].image}
      >
        {t(EVENT_LABELS[event.name])}
      </Label>
      <EventTimer event={event} now={now} />
    </div>
  );
};
