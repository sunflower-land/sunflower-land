import React, { type JSX, useId } from "react";

import { PIXEL_SCALE } from "features/game/lib/constants";
import { Panel, type PanelProps } from "../../../components/ui/Panel";
import type { Equipped } from "features/game/types/bumpkin";
import { Tab } from "components/ui/Tab";
import { SquareIcon } from "components/ui/SquareIcon";
import { SUNNYSIDE } from "assets/sunnyside";
import classNames from "classnames";
import { useSound } from "lib/utils/hooks/useSound";

/**
 * @icon The icon of the tab.
 * @name The name of the tab. (Must be translated if using string-based tabs)
 * @id The unique identifier of the tab. (Compulsory for string-based tabs)
 * @unread Whether the tab has unread content.
 * @alert Whether the tab has an alert.
 * @helper Whether to point an onboarding hand at the tab while it is not active.
 */
export interface PanelTabs<T extends string> {
  icon: string;
  name: string;
  unread?: boolean;
  alert?: boolean;
  helper?: boolean;
  id: T;
}

interface Props<T extends string> {
  tabs?: PanelTabs<T>[];
  currentTab?: T;
  setCurrentTab?: React.Dispatch<React.SetStateAction<T>>;
  accessibleTabsLabel?: string;
  title?: string | JSX.Element;
  secondaryAction?: JSX.Element;
  onClose?: () => void;
  onBack?: () => void;
  bumpkinParts?: Partial<Equipped>;
  className?: string;
  container?: React.FC<PanelProps>;
  children?: React.ReactNode;
}

/**
 * A custom panel built for the game.
 * @tabs The tabs of the panel. When using string-based tabs (T extends string),
 *       each tab must have an 'id' field for reliable identification.
 * @currentTab The current selected tab id. Defaults to the first tab id when not provided.
 * @setCurrentTab Dispatch method to set the current selected tab id.
 * @title The panel title.
 * @onClose The close panel method.  Close button will show if this is set.
 * @onBack The back button method.  Back button will show if this is set.
 * @bumpkinParts The list of bumpkin parts for the modal.
 * @className Additional class name for the parent panel.
 * @children The panel children content.
 */
export const CloseButtonPanel = <T extends string>({
  tabs,
  currentTab,
  setCurrentTab,
  accessibleTabsLabel,
  title,
  onClose,
  onBack,
  bumpkinParts,
  secondaryAction,
  className,
  children,
  container: Container = Panel,
}: Props<T>) => {
  const tabSound = useSound("tab");
  const button = useSound("button");

  const activeTab = currentTab ?? tabs?.[0]?.id;
  const tabListId = useId();
  const accessibleTabs = Boolean(accessibleTabsLabel && tabs?.length);
  const getTabId = (id: T) => `${tabListId}-tab-${id}`;
  const getPanelId = (id: T) => `${tabListId}-panel-${id}`;

  const handleTabClick = (index: T) => {
    setCurrentTab && setCurrentTab(index);
  };

  const handleTabKeyDown = (
    event: React.KeyboardEvent<HTMLDivElement>,
    index: number,
  ) => {
    if (!tabs?.length) return;

    let nextIndex: number;
    switch (event.key) {
      case "ArrowLeft":
        nextIndex = (index + tabs.length - 1) % tabs.length;
        break;
      case "ArrowRight":
        nextIndex = (index + 1) % tabs.length;
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = tabs.length - 1;
        break;
      case "Enter":
      case " ":
        nextIndex = index;
        break;
      default:
        return;
    }

    event.preventDefault();
    event.stopPropagation();
    const nextTab = tabs[nextIndex];
    if (nextTab.id !== activeTab) {
      tabSound.play();
      handleTabClick(nextTab.id);
    }
    document.getElementById(getTabId(nextTab.id))?.focus();
  };

  const showCloseButton = !!onClose;
  const showBackButton = !!onBack;

  return (
    <Container
      className={classNames(
        "relative max-h-[90vh] overflow-y-auto overflow-x-hidden scrollable",
        className,
      )}
      bumpkinParts={bumpkinParts}
      hasTabs={!!tabs}
    >
      {/* Tabs */}
      {tabs && (
        <div
          className="absolute flex"
          style={{
            top: `${PIXEL_SCALE * 1}px`,
            left: `0px`,
            right: `${PIXEL_SCALE * 1}px`,
          }}
        >
          <div
            className="flex overflow-x-auto scrollbar-hide mr-auto"
            role={accessibleTabs ? "tablist" : undefined}
            aria-label={accessibleTabs ? accessibleTabsLabel : undefined}
          >
            {tabs.map((tab, index) => {
              const tabContent = (
                <Tab
                  isFirstTab={index === 0}
                  className={classNames("relative mr-1", {
                    "group-focus-visible:outline group-focus-visible:-outline-offset-2":
                      accessibleTabs,
                  })}
                  isActive={activeTab === tab.id}
                  onClick={() => {
                    tabSound.play();
                    handleTabClick(tab.id);
                  }}
                >
                  <SquareIcon icon={tab.icon} width={7} />
                  <span
                    className={classNames(
                      "text-xs sm:text-sm text-ellipsis ml-1 whitespace-nowrap",
                      {
                        pulse: activeTab !== tab.id && tab.unread,
                      },
                    )}
                  >
                    {tab.name}
                  </span>
                  {tab.helper && activeTab !== tab.id && (
                    <img
                      className="absolute pointer-events-none z-30 animate-pulsate"
                      src={SUNNYSIDE.icons.click_icon}
                      style={{
                        // Kept inside the tab: the tab strip scrolls
                        // horizontally, so anything hanging outside is clipped.
                        width: `${PIXEL_SCALE * 10}px`,
                        right: `${PIXEL_SCALE * -1}px`,
                        top: `${PIXEL_SCALE * 3}px`,
                      }}
                    />
                  )}
                  {tab.alert && (
                    <img
                      src={SUNNYSIDE.icons.expression_alerted}
                      className="ml-2"
                      style={{
                        width: `${PIXEL_SCALE * 3}px`,
                      }}
                    />
                  )}
                </Tab>
              );

              if (!accessibleTabs) {
                return (
                  <React.Fragment key={`tab-${index}`}>
                    {tabContent}
                  </React.Fragment>
                );
              }

              return (
                <div
                  key={tab.id}
                  id={getTabId(tab.id)}
                  role="tab"
                  aria-label={tab.name}
                  aria-selected={activeTab === tab.id}
                  aria-controls={getPanelId(tab.id)}
                  tabIndex={activeTab === tab.id ? 0 : -1}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                  className="group flex shrink-0"
                >
                  {tabContent}
                </div>
              );
            })}
          </div>

          {secondaryAction && (
            <div
              className="flex-none cursor-pointer float-right"
              style={{
                height: `${PIXEL_SCALE * 11}px`,
                marginTop: `${PIXEL_SCALE * 1}px`,
                marginLeft: `${PIXEL_SCALE * 2}px`,
                marginRight: `${PIXEL_SCALE * 3}px`,
              }}
            >
              {secondaryAction}
            </div>
          )}
          {showCloseButton && (
            <img
              src={SUNNYSIDE.icons.close}
              className="flex-none cursor-pointer float-right"
              onClick={() => {
                onClose();
              }}
              style={{
                width: `${PIXEL_SCALE * 11}px`,
                height: `${PIXEL_SCALE * 11}px`,
                marginTop: `${PIXEL_SCALE * 1}px`,
                marginLeft: `${PIXEL_SCALE * 2}px`,
                marginRight: `${PIXEL_SCALE * 1}px`,
              }}
            />
          )}
        </div>
      )}

      {/* Content */}
      {accessibleTabs &&
        tabs
          ?.filter((tab) => tab.id !== activeTab)
          .map((tab) => (
            <div
              key={tab.id}
              id={getPanelId(tab.id)}
              role="tabpanel"
              aria-labelledby={getTabId(tab.id)}
              hidden
            />
          ))}
      <div
        id={
          accessibleTabs && activeTab !== undefined
            ? getPanelId(activeTab)
            : undefined
        }
        role={accessibleTabs ? "tabpanel" : undefined}
        aria-labelledby={
          accessibleTabs && activeTab !== undefined
            ? getTabId(activeTab)
            : undefined
        }
        tabIndex={accessibleTabs ? 0 : undefined}
      >
        {title && (
          <div className="flex text-center">
            {(showCloseButton || showBackButton) && !tabs && (
              <div
                className="flex-none"
                style={{
                  width: `${PIXEL_SCALE * 11}px`,
                }}
              >
                {showBackButton && (
                  <img
                    src={SUNNYSIDE.icons.arrow_left}
                    className="cursor-pointer"
                    onClick={() => {
                      button.play();
                      onBack();
                    }}
                    style={{
                      width: `${PIXEL_SCALE * 11}px`,
                    }}
                  />
                )}
              </div>
            )}
            <div className="grow mb-3 text-lg">{title}</div>
            {(showCloseButton || showBackButton) && !tabs && (
              <div className="flex-none">
                {showCloseButton && (
                  <img
                    src={SUNNYSIDE.icons.close}
                    className="cursor-pointer"
                    onClick={onClose}
                    style={{
                      width: `${PIXEL_SCALE * 11}px`,
                    }}
                  />
                )}
              </div>
            )}
          </div>
        )}
        {/* Float button to right so that context text will wrap around it */}
        {showCloseButton && !tabs && !title && (
          <img
            src={SUNNYSIDE.icons.close}
            className="absolute cursor-pointer z-20 top-3 right-3"
            onClick={onClose}
            style={{
              width: `${PIXEL_SCALE * 11}px`,
            }}
          />
        )}
        {children}
      </div>
    </Container>
  );
};
