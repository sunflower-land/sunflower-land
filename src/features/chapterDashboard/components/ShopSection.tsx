import React, { useState } from "react";

import { InnerPanel } from "components/ui/Panel";
import { Button } from "components/ui/Button";
import { Modal } from "components/ui/Modal";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { ChapterStore } from "features/world/ui/megastore/ChapterStore";
import type { GameState } from "features/game/types/game";
import { hasFeatureAccess } from "lib/flags";
import { ITEM_DETAILS } from "features/game/types/images";
import {
  ARCHIVE_ISLAND_LEVEL,
  hasArchiveIslandAccess,
} from "features/game/types/archive";
import { Label } from "components/ui/Label";
import { SUNNYSIDE } from "assets/sunnyside";
import { useNavigate } from "react-router";
import { useSound } from "lib/utils/hooks/useSound";
import shopIcon from "assets/icons/shop.png";
import { useAppTranslation } from "lib/i18n/useAppTranslations";

export const ShopSection: React.FC<{ gameState: GameState }> = ({
  gameState,
}) => {
  const { t } = useAppTranslation();
  const [show, setShow] = useState(false);
  const navigate = useNavigate();
  const travel = useSound("travel");
  const canVisitArchive = hasArchiveIslandAccess(gameState);

  return (
    <>
      <InnerPanel className="mb-2">
        <div className="p-1">
          <Button className="w-full relative" onClick={() => setShow(true)}>
            <span className="flex items-center justify-center gap-2 w-full">
              <span>{t("chapterDashboard.shop")}</span>
              <img src={shopIcon} className="h-5" />
            </span>
          </Button>
          {hasFeatureAccess(gameState, "ARCHIVE_ISLAND") && (
            <Button
              className="w-full relative mt-1"
              disabled={!canVisitArchive}
              onClick={() => {
                travel.play();
                navigate("/world/archive_island");
              }}
            >
              <span className="flex flex-wrap items-center justify-center gap-2 w-full">
                <span>{t("archive.visit")}</span>
                {canVisitArchive ? (
                  <img
                    src={ITEM_DETAILS["Archive Ticket"].image}
                    className="h-5"
                  />
                ) : (
                  <Label type="formula" icon={SUNNYSIDE.icons.lock}>
                    {t("world.lvl.requirement", {
                      lvl: ARCHIVE_ISLAND_LEVEL.level,
                    })}
                  </Label>
                )}
              </span>
            </Button>
          )}
        </div>
      </InnerPanel>

      <Modal show={show} onHide={() => setShow(false)}>
        <CloseButtonPanel
          tabs={[
            { icon: shopIcon, name: t("chapterDashboard.shop"), id: "shop" },
          ]}
          onClose={() => setShow(false)}
        >
          <div className="pb-20">
            <ChapterStore state={gameState} />
          </div>
        </CloseButtonPanel>
      </Modal>
    </>
  );
};
