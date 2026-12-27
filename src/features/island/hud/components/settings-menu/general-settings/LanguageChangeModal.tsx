import React, { useRef, useState } from "react";
import { Button } from "components/ui/Button";
import { Modal } from "components/ui/Modal";
import { CloseButtonPanel } from "features/game/components/CloseablePanel";
import { Panel } from "components/ui/Panel";
import { changeLanguage, loadLanguage } from "lib/i18n";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import {
  type LanguageCode,
  LANGUAGE_DETAILS,
} from "lib/i18n/dictionaries/language";
import { ConfirmationModal } from "components/ui/ConfirmationModal";
import { getKeys } from "lib/object";

export const LanguageSwitcher: React.FC = () => {
  const { t } = useAppTranslation();
  const initialLanguage = localStorage.getItem("language") || "en";
  const fontType = localStorage.getItem("settings.font") || "Default";
  const [language, setLanguage] = useState(initialLanguage);
  const [selected, setSelected] = useState<LanguageCode>("en");
  const [isConfirmModalOpen, setConfirmModal] = useState(false);
  const [showContributeLanguage, setShowContributeLanguage] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);
  // The language being switched to; cleared by Cancel while it downloads.
  const switchingTo = useRef<LanguageCode | undefined>(undefined);

  const handleChangeLanguage = async (languageCode: LanguageCode) => {
    if (switchingTo.current) return;
    switchingTo.current = languageCode;
    setIsSwitching(true);

    // Wait for the locale chunk so the reload boots from the HTTP cache.
    await loadLanguage(languageCode);
    if (switchingTo.current !== languageCode) return;

    await changeLanguage(languageCode);
    setLanguage(languageCode);
    location.reload();
  };

  const cancelChange = () => {
    switchingTo.current = undefined;
    setIsSwitching(false);
    setConfirmModal(false);
  };

  const getFontNameClass = (languageCode: LanguageCode): string => {
    const formatedFontType = fontType.replace(/[^a-zA-Z]/g, "");

    switch (languageCode) {
      case "ru":
        return `font-${languageCode}${formatedFontType}`;
      case "vi":
        return "font-vi";
      default:
        return "";
    }
  };

  const getFontSizeClass = (languageCode: LanguageCode): string => {
    switch (languageCode) {
      case "zh-CN":
        return "!text-[20px]";
      case "ru":
        return fontType === "Bold" ? "!text-[26px]" : "";
      default:
        return "";
    }
  };

  const languageArray = getKeys(LANGUAGE_DETAILS);
  return (
    <>
      <div className="p-1 space-y-2 max-h-[400px] overflow-y-auto scrollable">
        <div className="grid grid-cols-2 gap-1">
          {languageArray.map((languageCode) => (
            <Button
              key={languageCode}
              onClick={() => {
                // Start downloading while the player confirms.
                void loadLanguage(languageCode);
                setSelected(languageCode);
                setConfirmModal(true);
              }}
              disabled={language === languageCode}
            >
              {LANGUAGE_DETAILS[languageCode].languageImage.map(
                (img, index) => (
                  <img
                    key={index}
                    style={{ display: "inline-block", marginRight: "5px" }}
                    src={img}
                    alt={LANGUAGE_DETAILS[languageCode].imageAlt[index]}
                  />
                ),
              )}
              <span
                className={`${getFontNameClass(languageCode)} ${getFontSizeClass(languageCode)}`}
              >
                {LANGUAGE_DETAILS[languageCode].languageName}
              </span>
            </Button>
          ))}
        </div>
        <span>
          <a
            target="_blank"
            rel="noopener noreferrer"
            className="underline text-xs cursor-pointer"
            onClick={() => setShowContributeLanguage(true)}
          >
            {t("changeLanguage.contribute")}
          </a>
        </span>
      </div>
      <Modal
        show={showContributeLanguage}
        onHide={() => setShowContributeLanguage(false)}
      >
        <Panel className="sm:w-4/5 m-auto">
          <div className="flex flex-col p-2">
            <span className="text-sm text-center">
              <p>{t("changeLanguage.contribute.message")}</p>
              <p>
                <a
                  className="underline hover:text-white"
                  href="https://discord.gg/sunflowerland"
                  target="_blank"
                  rel="noreferrer"
                >
                  {t("statements.translation.joinDiscord")}
                </a>
              </p>
            </span>
          </div>
        </Panel>
      </Modal>
      <ConfirmationModal
        show={isConfirmModalOpen}
        onHide={cancelChange}
        messages={[t("changeLanguage.confirm")]}
        onCancel={cancelChange}
        onConfirm={() => handleChangeLanguage(selected)}
        disabled={isSwitching}
        confirmButtonLabel={t("confirm")}
      />
    </>
  );
};

interface LanguageChangeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LanguageChangeModal: React.FC<LanguageChangeModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { t } = useAppTranslation();
  return (
    <Modal show={isOpen} onHide={onClose}>
      <CloseButtonPanel
        title={t("gameOptions.generalSettings.changeLanguage")}
        onClose={onClose}
      >
        <LanguageSwitcher />
      </CloseButtonPanel>
    </Modal>
  );
};
