import { useAppTranslation } from "lib/i18n/useAppTranslations";
import React, { useContext, useState } from "react";
import { Button } from "components/ui/Button";
import * as Auth from "features/auth/lib/Provider";
import type { ContentComponentProps } from "../types";
import { ConfirmationModal } from "components/ui/ConfirmationModal";
import { removeJWT } from "features/auth/actions/social";

export const Account: React.FC<ContentComponentProps> = ({
  onSubMenuClick,
}) => {
  const { authService } = useContext(Auth.Context);
  const { t } = useAppTranslation();

  const [isConfirmLogoutModalOpen, showConfirmLogoutModal] = useState(false);

  const onLogout = () => {
    removeJWT();
    authService.send({ type: "LOGOUT" });
  };

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
        <Button onClick={() => onSubMenuClick("linkedAccounts")}>
          <span>{t("gameOptions.linkedAccounts")}</span>
        </Button>
        <Button onClick={() => onSubMenuClick("referAFriend")}>
          <span>{t("gameOptions.account.referFriend")}</span>
        </Button>
        <Button onClick={() => onSubMenuClick("faceRecognition")}>
          <span>{t("gameOptions.faceRecognition")}</span>
        </Button>
        <Button onClick={() => showConfirmLogoutModal(true)}>
          {t("gameOptions.logout")}
        </Button>
      </div>
      <ConfirmationModal
        show={isConfirmLogoutModalOpen}
        onHide={() => showConfirmLogoutModal(false)}
        messages={[t("gameOptions.confirmLogout")]}
        onCancel={() => showConfirmLogoutModal(false)}
        onConfirm={onLogout}
        confirmButtonLabel={t("gameOptions.logout")}
      />
    </>
  );
};
