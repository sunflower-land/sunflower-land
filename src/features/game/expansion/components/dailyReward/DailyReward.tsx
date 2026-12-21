import React from "react";
import { Modal } from "components/ui/Modal";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { InnerPanel, OuterPanel } from "components/ui/Panel";
import { DailyRewardClaim } from "features/game/components/DailyReward";
export const DailyRewardChest: React.FC<{
  show: boolean;
  onHide?: () => void;
}> = ({ show, onHide }) => {
  return (
    <Modal show={show} onHide={onHide} size="lg">
      <CloseButtonPanel onClose={onHide} container={OuterPanel}>
        <InnerPanel>
          <DailyRewardClaim onClaimed={onHide} />
        </InnerPanel>
      </CloseButtonPanel>
    </Modal>
  );
};
