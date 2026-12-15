import React, { useContext, useEffect, useRef, useState } from "react";

import { CropMachineModal } from "./CropMachineModal";
import { BuildingImageWrapper } from "../BuildingImageWrapper";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { ITEM_DETAILS } from "features/game/types/images";
import type { MachineState } from "features/game/lib/gameMachine";
import { Context } from "features/game/GameProvider";
import { useActorRef, useSelector } from "@xstate/react";
import {
  type Context as CropMachineContext,
  type MachineInterpreter,
  cropStateMachine,
  findGrowingCropPackIndex,
  hasReadyCrops,
  type CropMachineState,
  isCropPackReady,
  useCropMachineLiveNow,
} from "./lib/cropMachine";
import { Planting } from "./components/Planting";
import { Sprouting } from "./components/Sprouting";
import { Maturing } from "./components/Maturing";
import { Harvesting } from "./components/Harvesting";
import type { CropMachineBuilding } from "features/game/types/game";

import type { AddSeedsInput } from "features/game/events/landExpansion/supplyCropMachine";
import { SUNNYSIDE } from "assets/sunnyside";
import {
  getResolvedCropMachineQueue,
  useCropMachineView,
} from "./lib/cropMachineView";
import { getCropMachineBoostWindows } from "features/game/lib/boostWindows";

const _cropMachine = (id: string) => (state: MachineState) => {
  const machines = state.context.state.buildings["Crop Machine"];

  if (!machines) return undefined;

  return machines.find((machine) => machine.id === id);
};

const _growingCropPackStage = (state: CropMachineState) =>
  state.context.growingCropPackStage;
const _canHarvest = (state: CropMachineState) => state.context.canHarvest;
export const _running = (state: CropMachineState) => state.value === "running";
export const _idle = (state: CropMachineState) => state.value === "idle";
export const _paused = (state: CropMachineState) => state.value === "paused";

interface Props {
  id: string;
}

export const CropMachine: React.FC<Props> = ({ id }) => {
  const { gameService, showAnimations } = useContext(Context);
  const [showModal, setShowModal] = useState(false);

  const cropMachine = useSelector(
    gameService,
    _cropMachine(id),
  ) as CropMachineBuilding;
  // On a windowed machine (speed-rate model) the stored pack timings are caches
  // refreshed only on events; the view substitutes the DERIVED timings so a
  // Tortoise Shrine placed or expiring mid-grow is reflected live.
  const { queue, windowed, windows } = useCropMachineView(cropMachine);

  const now = useCropMachineLiveNow(queue);

  const cropMachineContext: CropMachineContext = {
    growingCropPackIndex: findGrowingCropPackIndex(queue, now),
    queue,
    unallocatedOilTime: cropMachine.unallocatedOilTime ?? 0,
    canHarvest: hasReadyCrops(queue, now),
  };

  const cropMachineService = useActorRef(cropStateMachine, {
    input: cropMachineContext,
  }) as unknown as MachineInterpreter;

  // The interpreter takes `cropMachineContext` only at creation; every later
  // change reaches it as an event. Crop-machine events send their own (see the
  // handlers below), but a WINDOWED machine's queue can also change with no
  // event at all — a Tortoise Shrine placed or expiring mid-grow re-derives
  // every pack's timing. Without this the 1s TICK would keep re-deriving the
  // sprite stage, `canHarvest` and running/paused from the stale queue while
  // the modal already shows the new times. `queue` is identity-stable out of
  // `useCropMachineView`'s `useMemo`, so this only fires on a real change.
  const syncedQueue = useRef(queue);
  useEffect(() => {
    if (syncedQueue.current === queue) return;
    syncedQueue.current = queue;

    cropMachineService.send({
      type: "SUPPLY_MACHINE",
      updatedQueue: queue,
      updatedUnallocatedOilTime: cropMachine.unallocatedOilTime ?? 0,
    });
  }, [queue, cropMachineService, cropMachine.unallocatedOilTime]);

  const growingCropPackStage = useSelector(
    cropMachineService,
    _growingCropPackStage,
  );
  const canHarvest = useSelector(cropMachineService, _canHarvest);
  const running = useSelector(cropMachineService, _running);
  const paused = useSelector(cropMachineService, _paused);

  const handleClick = () => setShowModal(true);
  const handleAddSeeds = (seeds: AddSeedsInput) => {
    gameService.send({
      type: "cropMachine.supplied",
      seeds,
      machineId: id,
    });
    const updated = gameService.getSnapshot();

    const machines = updated.context.state.buildings[
      "Crop Machine"
    ] as CropMachineBuilding[];

    const updatedMachine = machines.find(
      (machine) => machine.id === id,
    ) as CropMachineBuilding;

    cropMachineService.send({
      type: "SUPPLY_MACHINE",
      updatedQueue: updatedMachine.queue ?? [],
      updatedUnallocatedOilTime: cropMachine.unallocatedOilTime ?? 0,
    });
  };

  // Harvest every ready pack, one regular harvest event each. Harvesting
  // removes the pack from the queue, so look up the next ready one each time.
  // Readiness comes from the resolved queue (same as the modal): on a windowed
  // machine the stored `readyAt`s are caches that boosts may have outdated.
  const handleHarvestAll = () => {
    let queue: CropMachineBuilding["queue"] = [];

    for (let i = 0; i < 100; i++) {
      const state = gameService.getSnapshot().context.state;
      const machine = (
        state.buildings["Crop Machine"] as CropMachineBuilding[]
      ).find((m) => m.id === id);
      queue = machine?.queue ?? [];
      const resolvedQueue = machine
        ? getResolvedCropMachineQueue(
            machine,
            getCropMachineBoostWindows(state),
          )
        : [];

      // Resolved packs map 1:1 onto the stored queue, so indices line up.
      const packIndex = resolvedQueue.findIndex((pack) =>
        isCropPackReady(pack, Date.now()),
      );
      if (packIndex < 0) break;

      gameService.send({
        type: "cropMachine.harvested",
        packIndex,
        machineId: id,
      });
      const updated = gameService.getSnapshot();

      queue =
        (
          updated.context.state.buildings[
            "Crop Machine"
          ] as CropMachineBuilding[]
        ).find((m) => m.id === id)?.queue ?? [];
    }

    cropMachineService.send({
      type: "HARVEST_CROPS",
      updatedQueue: queue ?? [],
      updatedUnallocatedOilTime: cropMachine.unallocatedOilTime ?? 0,
    });
  };

  const handleHarvestPack = (packIndex: number) => {
    gameService.send({
      type: "cropMachine.harvested",
      packIndex,
      machineId: id,
    });
    const updated = gameService.getSnapshot();

    const machines = updated.context.state.buildings[
      "Crop Machine"
    ] as CropMachineBuilding[];

    const updatedMachine = machines.find(
      (machine) => machine.id === id,
    ) as CropMachineBuilding;

    cropMachineService.send({
      type: "HARVEST_CROPS",
      updatedQueue: updatedMachine.queue ?? [],
      updatedUnallocatedOilTime: cropMachine.unallocatedOilTime ?? 0,
    });
  };

  const handleRemovePack = (packIndex: number) => {
    gameService.send({
      type: "cropMachine.packRemoved",
      packIndex,
      machineId: id,
    });
    const updatedState = gameService.getSnapshot();

    const machines = updatedState.context.state.buildings["Crop Machine"];

    const updatedMachine = machines?.find((machine) => machine.id === id);

    if (!updatedMachine) return;

    cropMachineService.send({
      type: "SUPPLY_MACHINE",
      updatedQueue: updatedMachine.queue ?? [],
      updatedUnallocatedOilTime: updatedMachine.unallocatedOilTime ?? 0,
    });
  };

  const handleAddOil = (oil: number) => {
    gameService.send({
      type: "cropMachine.oilSupplied",
      oil,
      machineId: id,
    });
    const updated = gameService.getSnapshot();

    const machines = updated.context.state.buildings[
      "Crop Machine"
    ] as CropMachineBuilding[];

    const updatedMachine = machines.find(
      (machine) => machine.id === id,
    ) as CropMachineBuilding;

    cropMachineService.send({
      type: "SUPPLY_MACHINE",
      updatedQueue: updatedMachine.queue ?? [],
      updatedUnallocatedOilTime: updatedMachine.unallocatedOilTime ?? 0,
    });
  };

  const readyCrops = queue
    .filter((pack) => isCropPackReady(pack, now))
    .map((pack) => pack.crop);

  return (
    <>
      <BuildingImageWrapper name="Crop Machine" onClick={handleClick}>
        <div
          className="absolute bottom-0 pointer-events-none"
          style={{
            width: `${PIXEL_SCALE * 80}px`,
            height: `${PIXEL_SCALE * 64}px`,
          }}
        >
          {readyCrops.length > 0 && (
            <div
              className="absolute flex flex-wrap w-full items-center justify-center z-10"
              style={{
                top: `${PIXEL_SCALE * 16}px`,
                maxWidth: `${PIXEL_SCALE * 80}px`, // Ensure the images don't overflow the container
              }}
            >
              {readyCrops.map((crop, index) => (
                <img
                  key={index}
                  src={ITEM_DETAILS[crop].image}
                  className={
                    "img-highlight-heavy w-8 m-0.5" +
                    (showAnimations ? " ready" : "")
                  }
                />
              ))}
            </div>
          )}
          <img
            src={SUNNYSIDE.building.shadowCropMachine}
            className="absolute bottom-0 right-1"
            style={{ width: `${PIXEL_SCALE * 80}px` }}
          />
          <img
            src={SUNNYSIDE.building.idleMachine}
            className="w-full absolute"
            style={{
              width: `${PIXEL_SCALE * 80}px`,
              bottom: `${PIXEL_SCALE * 0}px`,
            }}
          />
          {(running || paused) && (
            <>
              <div id="cropMachine" className="border-1 border-black">
                {growingCropPackStage === "planting" && (
                  <Planting paused={paused} />
                )}
                {growingCropPackStage === "sprouting" && (
                  <Sprouting paused={paused} />
                )}
                {growingCropPackStage === "maturing" && (
                  <Maturing paused={paused} />
                )}
                {growingCropPackStage === "harvesting" && (
                  <Harvesting paused={paused} />
                )}
              </div>
            </>
          )}

          {canHarvest && (
            <img
              src={SUNNYSIDE.building.harvestedCropsImage}
              className="absolute bottom-2"
              style={{
                height: `${PIXEL_SCALE * 59}px`,
                width: `${PIXEL_SCALE * 15}px`,
              }}
            />
          )}
        </div>
      </BuildingImageWrapper>

      <CropMachineModal
        service={cropMachineService}
        queue={queue}
        unallocatedOilTime={cropMachine.unallocatedOilTime ?? 0}
        machine={cropMachine}
        windowed={windowed}
        windows={windows}
        show={showModal}
        onClose={() => setShowModal(false)}
        onAddSeeds={handleAddSeeds}
        onHarvestPack={handleHarvestPack}
        onHarvestAll={handleHarvestAll}
        onRemovePack={handleRemovePack}
        onAddOil={handleAddOil}
      />
    </>
  );
};
