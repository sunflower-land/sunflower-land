import { useReadContract } from "wagmi";

import type { GameTransaction } from "features/game/types/transactions";
import SunflowerLandWithdrawFlowerABI from "lib/blockchain/abis/SunflowerLandWithdrawFlower";
import { WITHDRAW_FLOWER_ADDRESS } from "lib/blockchain/Withdrawals";
import { useNow } from "lib/utils/hooks/useNow";
import {
  type FlowerWithdrawStatus,
  getFlowerWithdrawStatus,
} from "./flowerWithdrawStatus";

/**
 * Reads when a pending FLOWER withdrawal can be claimed from the withdraw
 * contract. `transaction.createdAt` can't be used: it moves every time the
 * withdrawal is signed again.
 *
 * Undefined for any other transaction.
 */
export function useFlowerWithdrawStatus(
  transaction?: GameTransaction,
): FlowerWithdrawStatus | undefined {
  const now = useNow({ live: true });
  const params =
    transaction?.event === "transaction.flowerWithdrawn"
      ? transaction.data.params
      : undefined;

  const { data: availableAt, isLoading } = useReadContract({
    abi: SunflowerLandWithdrawFlowerABI,
    address: params && WITHDRAW_FLOWER_ADDRESS[params.chainId],
    functionName: "availableAt",
    args: [params?.withdrawId ?? ""],
    chainId: params?.chainId as any,
    query: {
      enabled: !!params,
      retry: 1,
      // The ready time never changes once it is set. 0 means this node hasn't
      // seen the withdrawal yet, so ask again.
      staleTime: ({ state }) => (state.data ? Infinity : 0),
      refetchInterval: ({ state }) => (state.data === BigInt(0) ? 5000 : false),
    },
  });

  if (!params) return undefined;

  return getFlowerWithdrawStatus({ availableAt, isLoading, now });
}
