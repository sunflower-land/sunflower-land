import React from "react";

import { Button } from "components/ui/Button";
import letterIcon from "assets/icons/letter.png";
import { useAppTranslation } from "lib/i18n/useAppTranslations";

export const EmailButton: React.FC<{ onClick: () => void }> = ({ onClick }) => {
  const { t } = useAppTranslation();

  return (
    <Button
      className="mb-1 py-2 text-sm relative justify-start"
      onClick={onClick}
    >
      <div className="px-8 mr-2 flex">
        <img
          src={letterIcon}
          className="h-5 ml-2.5 mr-6 absolute left-0 top-2"
        />
        {t("emailLogin.button")}
      </div>
    </Button>
  );
};
