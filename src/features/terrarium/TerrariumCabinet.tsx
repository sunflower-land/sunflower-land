import React from "react";

import cabinet from "assets/terrarium/cabinet.png";
import incubatorSlot from "assets/terrarium/incubator_slot.png";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { MOCK_DRAGONLING_ART, type MockDragonling } from "./lib/mockTerrarium";

/** All positions and sizes below are art pixels on cabinet.png. */
const CABINET = { width: 61, height: 67 };

/** The cabinet is drawn at twice the size of the rest of the UI. */
const CABINET_SCALE = PIXEL_SCALE * 2;

type Area = { x: number; y: number; width: number; height: number };

const INCUBATOR_SLOTS: Area[] = [
  { x: 13, y: 19, width: 16, height: 2 },
  { x: 32, y: 19, width: 16, height: 2 },
];

/** `floor` is the row a Dragonling's feet stand on, from the cell's top. */
type Cell = Area & { floor: number };

const CELL_WIDTH = 17;
const CELL_ROWS = [
  { y: 32, height: 14, floor: 13 },
  { y: 46, height: 16, floor: 13 },
];

/** Left to right, then top to bottom. */
const CELLS: Cell[] = CELL_ROWS.flatMap((row) =>
  [5, 22, 39].map((x) => ({ x, width: CELL_WIDTH, ...row })),
);

const DRAGONLING = { width: 14, height: 11 };

const percent = (value: number, total: number) => `${(value / total) * 100}%`;

/** Percentages, so the art still lines up when a narrow screen shrinks it. */
const placeOnCabinet = ({ x, y, width, height }: Area) => ({
  left: percent(x, CABINET.width),
  top: percent(y, CABINET.height),
  width: percent(width, CABINET.width),
  height: percent(height, CABINET.height),
});

/** Redraws just this cell's part of the cabinet art, so it can be greyed. */
const cellArt = ({ x, y, width, height }: Area): React.CSSProperties => ({
  backgroundImage: `url(${cabinet})`,
  backgroundSize: `${percent(CABINET.width, width)} ${percent(CABINET.height, height)}`,
  backgroundPosition: `${percent(x, CABINET.width - width)} ${percent(y, CABINET.height - height)}`,
  imageRendering: "pixelated",
});

interface Props {
  /** Hatched Dragonlings, in cell order. */
  dragonlings: MockDragonling[];
  openCells: number;
}

export const TerrariumCabinet: React.FC<Props> = ({
  dragonlings,
  openCells,
}) => (
  <div
    className="relative max-w-full"
    style={{
      width: `${CABINET.width * CABINET_SCALE}px`,
      aspectRatio: `${CABINET.width} / ${CABINET.height}`,
    }}
  >
    <img src={cabinet} className="absolute w-full h-full" />

    {INCUBATOR_SLOTS.map((slot, index) => (
      <img
        key={index}
        src={incubatorSlot}
        className="absolute"
        style={placeOnCabinet(slot)}
      />
    ))}

    {CELLS.map((cell, index) => {
      if (index >= openCells) {
        return (
          <div
            key={index}
            className="absolute grayscale brightness-75"
            style={{ ...placeOnCabinet(cell), ...cellArt(cell) }}
          />
        );
      }

      const dragonling = dragonlings[index];

      return (
        <div key={index} className="absolute" style={placeOnCabinet(cell)}>
          {dragonling && (
            <img
              src={
                MOCK_DRAGONLING_ART[dragonling.visual.sprite][
                  dragonling.visual.colourway
                ]
              }
              alt={dragonling.name}
              className="absolute"
              style={{
                left: percent(2, cell.width),
                top: percent(cell.floor - DRAGONLING.height, cell.height),
                width: percent(DRAGONLING.width, cell.width),
                height: percent(DRAGONLING.height, cell.height),
              }}
            />
          )}
        </div>
      );
    })}
  </div>
);
