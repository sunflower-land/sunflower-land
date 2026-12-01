import { useContext } from "react";
import { useSelector } from "@xstate/react";
import useSWR from "swr";
import * as AuthProvider from "features/auth/lib/Provider";
import type { AuthMachineState } from "features/auth/lib/authMachine";
import { getPlayer } from "../actions/getPlayer";
import { useBuddies } from "./useBuddies";

const _token = (state: AuthMachineState) =>
  state.context.user.rawToken as string;

/**
 * A buddy's name and clothing. Shares its cache with the player modal, and
 * falls back to the farm id until (or unless) the profile loads.
 */
export function useBuddyProfile(buddyId: number | undefined) {
  const { authService } = useContext(AuthProvider.Context);
  const token = useSelector(authService, _token);
  const { farmId } = useBuddies();

  const { data } = useSWR(
    [buddyId ? "player" : null, token, farmId, buddyId],
    ([type, token, farmId, followedPlayerId]) => {
      if (!type || !followedPlayerId) return;

      return getPlayer({ token, farmId, followedPlayerId });
    },
    { revalidateOnFocus: false },
  );

  return {
    name: data?.data?.username || `#${buddyId}`,
    clothing: data?.data?.clothing,
  };
}
