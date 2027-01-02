/**
 * Where a FLOWER withdrawal sits in the on-chain cooldown.
 *
 * - loading: the ready time has not been read from the chain yet
 * - cooldown: it cannot be claimed before `readyAt`
 * - ready: the cooldown is over
 * - unknown: there is no ready time to show. The withdraw contract has no
 *   cooldown, or the read failed. The contract enforces the wait either way.
 */
export type FlowerWithdrawStatus =
  | { status: "loading" }
  | { status: "cooldown"; readyAt: number }
  | { status: "ready" }
  | { status: "unknown" };

export function getFlowerWithdrawStatus({
  availableAt,
  isLoading,
  now,
}: {
  /** Seconds since epoch, as stored on chain. 0 if not validated. */
  availableAt?: bigint;
  isLoading: boolean;
  now: number;
}): FlowerWithdrawStatus {
  if (availableAt) {
    const readyAt = Number(availableAt) * 1000;

    return now < readyAt
      ? { status: "cooldown", readyAt }
      : { status: "ready" };
  }

  return { status: isLoading ? "loading" : "unknown" };
}
