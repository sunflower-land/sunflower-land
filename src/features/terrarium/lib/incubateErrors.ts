import type { TranslationKeys } from "lib/i18n/dictionaries/types";

/** Why the server did not start an Egg, as it names them. */
const INCUBATE_REFUSAL_LABELS = new Map<string | undefined, TranslationKeys>([
  ["TERRARIUM_NOT_PLACED", "terrarium.incubate.notPlaced"],
  ["TERRARIUM_NOT_READY", "terrarium.incubate.notReady"],
  ["DRAGON_EGG_NOT_FOUND", "terrarium.incubate.eggNotFound"],
  ["NOT_ENOUGH_ITEMS", "terrarium.incubate.missing"],
  ["NOT_ENOUGH_COINS", "terrarium.incubate.missing"],
  ["TERRARIUM_FULL", "terrarium.incubate.full"],
  ["INCUBATORS_FULL", "terrarium.incubate.domeBusy"],
]);

export type IncubateAnswer =
  /** `acknowledge`: the game waits for a CONTINUE before it carries on. */
  | { type: "started"; acknowledge: boolean }
  /** Refused for a reason the popup has a line for. */
  | { type: "refused"; label: TranslationKeys }
  /** Anything else that went wrong: the game's own error screen shows it. */
  | { type: "failed" };

/** The game machine, as far as the answer is read from it. */
type IncubateState = {
  matches: (
    state:
      | "incubatingDragonling"
      | "incubatingDragonlingSuccess"
      | "incubatingDragonlingFailed",
  ) => boolean;
  context: { errorCode?: string };
};

/**
 * How a sent Egg ended, or undefined while the call is still running. The
 * game can leave the call without stopping at its success state, and the
 * Egg has started then too.
 */
export function getIncubateAnswer(
  state: IncubateState,
): IncubateAnswer | undefined {
  if (state.matches("incubatingDragonling")) return undefined;

  if (state.matches("incubatingDragonlingFailed")) {
    const label = INCUBATE_REFUSAL_LABELS.get(state.context.errorCode);
    return label ? { type: "refused", label } : { type: "failed" };
  }

  return {
    type: "started",
    acknowledge: state.matches("incubatingDragonlingSuccess"),
  };
}
