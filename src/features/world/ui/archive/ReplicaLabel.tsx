import React from "react";
import { Label } from "components/ui/Label";
import { useAppTranslation } from "lib/i18n/useAppTranslations";

/** Marks an item as a replica of a past tradable item. */
export const ReplicaLabel: React.FC<{ className?: string }> = ({
  className,
}) => {
  const { t } = useAppTranslation();

  return (
    <Label type="formula" className={className}>
      {t("archive.replica")}
    </Label>
  );
};
