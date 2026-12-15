import React, { useContext } from "react";

import { Context } from "features/game/GameProvider";
import { useSelector } from "@xstate/react";
import { MoveableComponent } from "../collectibles/MovableComponent";
import { Bud as _Bud } from "../collectibles/components/Bud";
import type { MachineState } from "features/game/lib/gameMachine";

export interface BudProps {
  id: string;
  x: number;
  y: number;
}

const _gameMachineState = (state: MachineState) => state;
const isLandscaping = (state: MachineState) => state.matches("landscaping");

const BudComponent: React.FC<BudProps> = ({ id, x, y }) => {
  const { gameService } = useContext(Context);
  const gameState = useSelector(gameService, _gameMachineState);
  const buds = gameState.context.state.buds ?? {};
  const landscaping = useSelector(gameService, isLandscaping);
  const bud = buds[Number(id)];

  if (landscaping)
    return (
      <MoveableComponent name="Bud" id={String(id)} index={0} x={x} y={y}>
        <_Bud id={String(id)} type={bud.type} flipped={bud.flipped} />
      </MoveableComponent>
    );

  return <_Bud id={String(id)} type={bud.type} flipped={bud.flipped} />;
};

export const Bud = React.memo(BudComponent);
