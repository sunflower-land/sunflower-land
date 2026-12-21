import React, { useState } from "react";
import type { GameState } from "features/game/types/game";
import { Chip } from "components/ui/Chip";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { ChapterCollections } from "./ChapterCollections";
import { EventCollections } from "./EventCollections";
import { MilestoneList } from "../components/MilestoneList";
import { SUNNYSIDE } from "assets/sunnyside";
import {
  COLLECTION_MILESTONES,
  type MilestoneName,
} from "features/game/types/milestones";
import { hasFeatureAccess } from "lib/flags";
import { getKeys } from "lib/object";

type CollectionType = "chapters" | "events";

type Props = {
  state: GameState;
  onClose: () => void;
  onMilestoneReached: (milestoneName: MilestoneName) => void;
};

export const Collections: React.FC<Props> = ({
  state,
  onClose,
  onMilestoneReached,
}) => {
  const { t } = useAppTranslation();
  const [selected, setSelected] = useState<CollectionType>("chapters");

  // Inside each list, so it scrolls away with it
  const header = hasFeatureAccess(state, "ARCHIVE_ISLAND") && (
    <MilestoneList
      title={t("codex.milestones")}
      icon={SUNNYSIDE.icons.treasure}
      names={getKeys(COLLECTION_MILESTONES)}
      state={state}
      onMilestoneReached={onMilestoneReached}
    />
  );

  return (
    <div className="flex flex-col h-full">
      <div className="flex gap-2 px-1 mt-1 mb-1">
        <Chip
          selected={selected === "chapters"}
          onClick={() => setSelected("chapters")}
        >
          {t("season.codex.chapterCollections")}
        </Chip>
        <Chip
          selected={selected === "events"}
          onClick={() => setSelected("events")}
        >
          {t("season.codex.eventCollections")}
        </Chip>
      </div>
      <div className="flex-1 min-h-0">
        {selected === "chapters" ? (
          <ChapterCollections state={state} onClose={onClose} header={header} />
        ) : (
          <EventCollections state={state} onClose={onClose} header={header} />
        )}
      </div>
    </div>
  );
};
