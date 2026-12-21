import Decimal from "decimal.js-light";
import { produce } from "immer";

import { getCodexSectionProgress } from "features/game/lib/codexRegistration";
import {
  CODEX_SECTIONS,
  getCodexSectionReward,
  type CodexSection,
} from "features/game/types/codexSections";
import type { GameState } from "features/game/types/game";
import { hasFeatureAccess } from "lib/flags";
import { getKeys } from "lib/object";

export type ClaimCodexSectionAction = {
  type: "codexSection.claimed";
  section: CodexSection;
};

type Options = {
  state: Readonly<GameState>;
  action: ClaimCodexSectionAction;
  createdAt?: number;
};

export function claimCodexSection({
  state,
  action,
  createdAt = Date.now(),
}: Options): GameState {
  return produce(state, (game) => {
    const { section } = action;

    if (!hasFeatureAccess(game, "ARCHIVE_ISLAND")) {
      throw new Error("Codex section rewards are not available");
    }

    if (!CODEX_SECTIONS.includes(section)) {
      throw new Error("Codex section does not exist");
    }

    if (game.codex?.claimed?.[section]) {
      throw new Error("Codex section reward already claimed");
    }

    if (!getCodexSectionProgress(state, section).isComplete) {
      throw new Error("Codex section is not complete");
    }

    const reward = getCodexSectionReward(section);
    getKeys(reward).forEach((name) => {
      game.inventory[name] = (game.inventory[name] ?? new Decimal(0)).add(
        reward[name] ?? 0,
      );
    });

    game.codex = {
      ...game.codex,
      registered: game.codex?.registered ?? {},
      claimed: { ...game.codex?.claimed, [section]: createdAt },
    };
  });
}
