import React from "react";

import type { Equipped } from "features/game/types/bumpkin";
import { getWornReplicas } from "features/game/types/wearableReplicas";
import { ReplicaLabel } from "./ReplicaLabel";

/** Tells anyone viewing a Bumpkin which of its wearables are replicas. */
export const WornReplicas: React.FC<{ outfit: Equipped }> = ({ outfit }) => {
  const replicas = getWornReplicas(outfit);

  if (!replicas.length) return null;

  return (
    <div className="flex flex-wrap items-center gap-1 px-1 pb-1">
      <ReplicaLabel />
      <span className="text-xxs">{replicas.join(", ")}</span>
    </div>
  );
};
