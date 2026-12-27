import { useEffect, useState } from "react";
import { isEqual } from "lodash";

/** useEffect that compares its dependencies by value, not by reference. */
export function useDeepEffect(callback: () => void, dependencies: any[]) {
  const [stable, setStable] = useState(dependencies);

  if (stable !== dependencies && !isEqual(stable, dependencies)) {
    setStable(dependencies);
  }

  // Only a deep change re-runs it, not a new callback
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  useEffect(callback, [stable]);
}
