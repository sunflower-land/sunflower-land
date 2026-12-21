import React, { useContext, useState } from "react";

import { SUNNYSIDE } from "assets/sunnyside";
import giftIcon from "assets/icons/gift.png";
import { Label } from "components/ui/Label";
import { ModalOverlay } from "components/ui/ModalOverlay";
import { ButtonPanel, InnerPanel } from "components/ui/Panel";
import { ResizableBar } from "components/ui/ProgressBar";
import { Context } from "features/game/GameProvider";
import type { GameState } from "features/game/types/game";
import { MILESTONES, type MilestoneName } from "features/game/types/milestones";
import { useNow } from "lib/utils/hooks/useNow";
import { MilestonePanel } from "./Milestone";
import { MilestoneTracker } from "./MilestoneTracker";

/** A Codex page's milestones, and the window to read and claim each one. */
export const MilestoneList: React.FC<{
  title: string;
  icon: string;
  names: MilestoneName[];
  state: GameState;
  onMilestoneReached: (milestoneName: MilestoneName) => void;
}> = ({ title, icon, names, state, onMilestoneReached }) => {
  const { gameService } = useContext(Context);
  const [selected, setSelected] = useState<MilestoneName>();
  const now = useNow();

  const { milestones } = state;

  const claim = (milestone: MilestoneName) => {
    gameService.send({ type: "milestone.claimed", milestone });
    onMilestoneReached(milestone);
    setSelected(undefined);
  };

  return (
    <>
      <InnerPanel className="space-y-2">
        <div className="flex flex-col space-y-2">
          <div className="flex justify-between px-1.5">
            <Label icon={icon} type="default">
              {title}
            </Label>
            <MilestoneTracker
              milestones={names}
              claimedMilestones={milestones}
            />
          </div>

          <div className="px-1.5 py-2 flex overflow-x-auto scrollable">
            {names.map((name) => (
              <ButtonPanel
                key={name}
                className="flex mr-2 flex-col items-center justify-center relative w-[100px] h-[80px] shrink-0"
                onClick={() => setSelected(name)}
              >
                <span
                  className="text-xs text-center w-full"
                  style={{ textOverflow: "ellipsis", overflowX: "clip" }}
                >
                  {name}
                </span>
                <img
                  src={milestones[name] ? SUNNYSIDE.icons.confirm : giftIcon}
                  className="h-6 absolute -top-4 -right-4"
                />
                <div
                  className="absolute w-full left-0 right-0 flex justify-center"
                  style={{ bottom: "-12px" }}
                >
                  <ResizableBar
                    percentage={MILESTONES[name].percentageComplete({
                      game: state,
                      now,
                    })}
                    type="progress"
                  />
                </div>
              </ButtonPanel>
            ))}
          </div>
        </div>
      </InnerPanel>
      <ModalOverlay
        show={!!selected}
        className="z-auto"
        onBackdropClick={() => setSelected(undefined)}
      >
        {selected && (
          <MilestonePanel
            name={selected}
            state={state}
            onClaim={() => claim(selected)}
            onBack={() => setSelected(undefined)}
          />
        )}
      </ModalOverlay>
    </>
  );
};
