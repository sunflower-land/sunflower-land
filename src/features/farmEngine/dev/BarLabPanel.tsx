import React, { useEffect, useState } from "react";
import { InnerPanel } from "components/ui/Panel";
import {
  BAR_FONTS,
  BAR_SIZES,
  BAR_STYLES,
  barLab,
  type BarLabChoice,
} from "../components/barLab";

/**
 * Experimental switcher for the in-world progress bar [barLab.ts]: step
 * through bar styles, fonts and sizes and every bar on the farm restyles
 * live. Shown on dev builds, or after opening the farm once with `?barlab`.
 * Dev tooling only — English labels on purpose, not player-facing.
 */

type Row = {
  key: keyof BarLabChoice;
  label: string;
  options: readonly { id: string; name: string }[];
};

const ROWS: Row[] = [
  { key: "style", label: "Bar", options: BAR_STYLES },
  { key: "font", label: "Font", options: BAR_FONTS },
  { key: "size", label: "Size", options: BAR_SIZES },
];

export const BarLabPanel: React.FC = () => {
  const [choice, setChoice] = useState(barLab.get());
  useEffect(() => {
    const unsubscribe = barLab.subscribe(() => setChoice(barLab.get()));
    return () => {
      unsubscribe();
    };
  }, []);

  const step = (row: Row, delta: number) => {
    const index = row.options.findIndex(
      (option) => option.id === choice[row.key],
    );
    const next =
      row.options[(index + delta + row.options.length) % row.options.length];
    barLab.set({ [row.key]: next.id });
  };

  return (
    <div className="absolute top-20 left-1/2 -translate-x-1/2 pointer-events-auto">
      <InnerPanel>
        <div className="flex flex-col gap-0.5 px-1 text-xs">
          {ROWS.map((row) => {
            const current =
              row.options.find((option) => option.id === choice[row.key]) ??
              row.options[0];
            return (
              <div key={row.key} className="flex items-center gap-1">
                <span className="w-8">{row.label}</span>
                <button
                  type="button"
                  className="px-1 cursor-pointer"
                  onClick={() => step(row, -1)}
                >
                  {"<"}
                </button>
                <select
                  className="w-44 text-black text-xs"
                  value={current.id}
                  onChange={(event) =>
                    barLab.set({ [row.key]: event.target.value })
                  }
                >
                  {row.options.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="px-1 cursor-pointer"
                  onClick={() => step(row, 1)}
                >
                  {">"}
                </button>
              </div>
            );
          })}
        </div>
      </InnerPanel>
    </div>
  );
};
