import { CROPS, type CropName } from "features/game/types/crops";
import type { GrowthStage } from "features/island/plots/components/Soil";
import type { CropPlot } from "features/game/types/game";

export const getGrowthStage = (
  cropName?: CropName,
  percentage?: number,
): GrowthStage | undefined => {
  if (!cropName || percentage === undefined) return undefined;
  if (percentage >= 100) return "ready";
  if (percentage >= 50) return "almost";
  if (percentage >= 25) return "halfway";
  return "seedling";
};

export const getHarvestMetrics = ({
  cropName,
  plot,
  plantedAt,
}: {
  cropName?: CropName;
  plot: CropPlot;
  plantedAt?: number;
}): {
  harvestSeconds: number;
  startAt: number;
  baseDurationMs: number;
} => {
  const plantedTimestamp = plantedAt ?? plot.crop?.plantedAt ?? 0;

  if (!cropName || !plantedTimestamp) {
    return { harvestSeconds: 0, startAt: 0, baseDurationMs: 0 };
  }

  // A crop with no marker reads as its raw grow time.
  const baseDurationMs =
    (plot.crop?.name === cropName ? plot.crop?.baseDurationMs : undefined) ??
    CROPS[cropName].harvestSeconds * 1000;

  return {
    baseDurationMs,
    harvestSeconds: baseDurationMs / 1000,
    startAt: plantedTimestamp,
  };
};
