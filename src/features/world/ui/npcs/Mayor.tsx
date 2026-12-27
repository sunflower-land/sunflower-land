import React, { useState, useContext, useMemo, useEffect, useRef } from "react";
import { useSelector } from "@xstate/react";
import { Context } from "features/game/GameProvider";
import * as AuthProvider from "features/auth/lib/Provider";

import { Button } from "components/ui/Button";
import { CloseButtonPanel } from "../../../game/components/CloseablePanel";
import {
  type Message,
  SpeakingModal,
  SpeakingText,
} from "../../../game/components/SpeakingModal";
import { NPC_WEARABLES } from "lib/npcs";
import { validateUsername, checkUsername } from "lib/username";
import { ButtonPanel, Panel } from "components/ui/Panel";
import { NPCIcon } from "features/island/bumpkin/components/NPC";
import debounce from "lodash.debounce";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { Label } from "components/ui/Label";
import { ITEM_DETAILS } from "features/game/types/images";
import { gameAnalytics } from "lib/gameAnalytics";
import { useNow } from "lib/utils/hooks/useNow";
import { getPlazaNPCLabel, mayorGuideManager } from "./mayorGuide";
import type { AuthMachineState } from "features/auth/lib/authMachine";
import { playActionSound } from "lib/utils/actionSounds";

const _authMachineState = (state: AuthMachineState) => state;

const COOLDOWN = 1000 * 60 * 60 * 24 * 30; // 30 days
const gemCost = 250;

interface MayorProps {
  onClose: () => void;
}

export const Mayor: React.FC<MayorProps> = ({ onClose }) => {
  const { authService } = useContext(AuthProvider.Context);
  const authState = useSelector(authService, _authMachineState);

  const { gameService } = useContext(Context);
  const currentUsername = useSelector(
    gameService,
    (state) => state.context.state.username,
  );
  const usernameChangeSuccess = useSelector(gameService, (state) =>
    state.matches("changingUsernameSuccess"),
  );
  const usernameChangeFailed = useSelector(gameService, (state) =>
    state.matches("changingUsernameFailed"),
  );

  const lastChangeAt = useSelector(
    gameService,
    (state) => state.context.state.settings.username?.setAt ?? 0,
  );
  const hasEnoughGems = useSelector(gameService, (state) => {
    const inventory = state.context.state.inventory;
    return inventory.Gem?.gte(gemCost) ?? false;
  });

  const [username, setUsername] = useState<string>();
  const [validationState, setValidationState] = useState<string | null>(null);

  const [tab, setTab] = useState<number>(0);
  const [state, setState] = useState<
    "idle" | "loading" | "success" | "error" | "checking"
  >("idle");

  // Ticks until the name-change cooldown ends, so the option opens up even
  // if it runs out while the panel is open
  const now = useNow({ live: true, autoEndAt: lastChangeAt + COOLDOWN });

  const alreadyHaveUsername = !!currentUsername;
  const { t } = useAppTranslation();

  // debounced function to check if username is available
  const debouncedCheckUsername = useMemo(
    () =>
      debounce(async (token: string, username: string) => {
        try {
          const result = await checkUsername(token, username);
          setValidationState(result.success ? null : "Username already taken");
        } catch {
          setValidationState("Error checking username, please try again");
        } finally {
          setState("idle");
        }
      }, 300),
    [],
  );

  const applyUsername = async () => {
    setTab(1);
    setState("loading");
    try {
      gameService.send({
        type: "username.changed",
        effect: { type: "username.changed", username: username as string },
        authToken: authState.context.user.rawToken as string,
      });
      gameService.send({
        type: "UPDATE_USERNAME",
        username: username as string,
      });
      gameAnalytics.trackSink({
        currency: "Gem",
        amount: gemCost,
        type: "Fee",
        item: "Username Change",
      });
    } catch {
      setValidationState("Error saving username, please try again");
      setState("idle");
    }
  };

  // Only a change that succeeds while open, not a success state left over from before mount
  const wasUsernameChangeSuccess = useRef(usernameChangeSuccess);
  useEffect(() => {
    if (usernameChangeSuccess) {
      if (!wasUsernameChangeSuccess.current) playActionSound("confirm");
      // Follows the game machine's result
      // oxlint-disable-next-line react-hooks/set-state-in-effect
      setState("success");
      setTab(4);
    }
    wasUsernameChangeSuccess.current = usernameChangeSuccess;
  }, [usernameChangeSuccess]);

  useEffect(() => {
    if (usernameChangeFailed) {
      // Follows the game machine's result
      // oxlint-disable-next-line react-hooks/set-state-in-effect
      setState("error");
    }
  }, [usernameChangeFailed]);

  const isOnCooldown = now - lastChangeAt < COOLDOWN;
  const daysToNextChange = Math.ceil(
    (COOLDOWN - (now - lastChangeAt)) / (1000 * 60 * 60 * 24),
  );

  const guideNPCs = mayorGuideManager.npcs;
  const canGuide = guideNPCs.length > 0;

  // Changing a name: the cooldown, or the offer to pay for a new one
  const nameChangeMessages: Message[] = isOnCooldown
    ? [
        {
          text: t("mayor.plaza.usernameChangedRecently"),
        },
        {
          text: t("mayor.plaza.cooldown", {
            days: daysToNextChange,
          }),
        },
      ]
    : [
        {
          text: t("mayor.plaza.changeNamePrompt"),
          actions: [
            {
              text: t("no.thanks"),
              cb: onClose,
            },
            {
              text: t("yes.please"),
              cb: () => setTab(1),
            },
          ],
        },
      ];

  return (
    <>
      {tab === 0 && (
        <Panel bumpkinParts={NPC_WEARABLES.mayor}>
          {alreadyHaveUsername ? (
            <SpeakingText
              // Start over if the cooldown ends mid-dialogue: its messages change
              key={String(isOnCooldown)}
              onClose={onClose}
              message={[
                {
                  text: t("mayor.plaza.alreadyMet", {
                    username: currentUsername,
                  }),
                  ...(canGuide && {
                    actions: [
                      {
                        text: t("no.thanks"),
                        cb: onClose,
                      },
                      {
                        text: t("mayor.guide.changeName"),
                        cb: () => setTab(6),
                      },
                      {
                        text: t("mayor.guide.showMeAround"),
                        cb: () => setTab(5),
                      },
                    ],
                  }),
                },
                ...(canGuide ? [] : nameChangeMessages),
              ]}
            />
          ) : (
            <SpeakingText
              onClose={onClose}
              message={[
                {
                  text: t("mayor.plaza.intro"),
                },
                {
                  text: t("mayor.plaza.role"),
                },
                {
                  text: t("mayor.plaza.fixNamePrompt"),
                  actions: [
                    {
                      text: t("no.thanks"),
                      cb: () => {
                        onClose();
                      },
                    },
                    ...(canGuide
                      ? [
                          {
                            text: t("mayor.guide.showMeAround"),
                            cb: () => setTab(5),
                          },
                        ]
                      : []),
                    {
                      text: t("yes.please"),
                      cb: () => {
                        setTab(1);
                      },
                    },
                  ],
                },
              ]}
            />
          )}
        </Panel>
      )}

      {tab === 5 && (
        <CloseButtonPanel
          onClose={onClose}
          onBack={() => setTab(0)}
          title={t("mayor.guide.showMeAround")}
          bumpkinParts={NPC_WEARABLES.mayor}
        >
          <div className="flex flex-col gap-1 p-1">
            <span className="text-sm mb-1">{t("mayor.guide.whoToMeet")}</span>
            <div className="grid grid-cols-2 overflow-y-auto max-h-[60vh] scrollable">
              {guideNPCs.map((npc) => (
                <ButtonPanel
                  key={npc}
                  className="flex flex-row items-center gap-1 m-0.5 text-xs"
                  onClick={() => {
                    onClose();
                    mayorGuideManager.request(npc);
                  }}
                >
                  <NPCIcon parts={NPC_WEARABLES[npc]} />
                  <span className="truncate">{getPlazaNPCLabel(npc)}</span>
                </ButtonPanel>
              ))}
            </div>
          </div>
        </CloseButtonPanel>
      )}

      {tab === 6 && (
        <Panel bumpkinParts={NPC_WEARABLES.mayor}>
          <SpeakingText
            key={String(isOnCooldown)}
            onClose={onClose}
            message={nameChangeMessages}
          />
        </Panel>
      )}

      {tab === 1 && (
        <CloseButtonPanel
          onClose={state === "loading" ? undefined : onClose}
          bumpkinParts={NPC_WEARABLES.mayor}
        >
          <>
            <div className="flex flex-col items-center p-1">
              <span>{t("mayor.plaza.enterUsernamePrompt")}</span>
              <div className="flex flex-col gap-2 w-full mt-3">
                <input
                  type="string"
                  name="Username"
                  autoComplete="off"
                  className={
                    "text-shadow shadow-inner shadow-black bg-brown-200 w-full p-2 text-center"
                  }
                  value={username}
                  onChange={(e) => {
                    setState("checking");
                    setUsername(e.target.value);
                    const validationState = validateUsername(
                      e.target.value,
                      currentUsername,
                    );
                    setValidationState(validationState);

                    debouncedCheckUsername.cancel();

                    if (!validationState) {
                      debouncedCheckUsername(
                        authState.context.user.rawToken as string,
                        e.target.value,
                      );
                    } else {
                      setState("idle");
                    }
                  }}
                />

                <div className="flex flex-row justify-between gap-2">
                  <Label
                    type={"info"}
                    icon={ITEM_DETAILS.Gem.image}
                    className="text-xs"
                  >
                    {`${gemCost} Gems`}
                  </Label>
                  {!hasEnoughGems && (
                    <Label type="danger" className="text-xs">
                      {t("mayor.plaza.notEnoughGems")}
                    </Label>
                  )}
                  {hasEnoughGems && validationState && (
                    <Label type="danger" className="text-xs">
                      {validationState}
                    </Label>
                  )}
                </div>
              </div>
            </div>
            <Button
              className="overflow-hidden"
              type="submit"
              onClick={state !== "idle" ? undefined : () => setTab(2)}
              disabled={
                Boolean(validationState) ||
                state !== "idle" ||
                !username ||
                !hasEnoughGems
              }
            >
              {state === "idle"
                ? t("submit")
                : state === "loading"
                  ? t("submitting")
                  : state === "success"
                    ? t("success")
                    : state === "error"
                      ? t("error")
                      : state === "checking"
                        ? "Checking availability..."
                        : t("submit")}
            </Button>
          </>
        </CloseButtonPanel>
      )}

      {tab === 2 && (
        <CloseButtonPanel
          onClose={onClose}
          bumpkinParts={{
            ...NPC_WEARABLES.mayor,
            body: "Light Brown Worried Farmer Potion",
          }}
          onBack={() => setTab(1)}
          title="Beware!"
        >
          <>
            <div className="flex flex-col space-y-2 px-1 pb-2 pt-0">
              <span>
                {t("mayor.plaza.usernameValidation")}{" "}
                <a
                  className="cursor-pointer underline hover:text-gray-400"
                  href="https://docs.sunflower-land.com/legal-and-support/terms-of-service/code-of-conduct"
                  target="_blank"
                  rel="noreferrer"
                >
                  {t("mayor.codeOfConduct")}
                </a>
                {"."} {t("mayor.failureToComply")}
                {""}
              </span>
            </div>

            <Button onClick={applyUsername}>{t("confirm")}</Button>
          </>
        </CloseButtonPanel>
      )}

      {tab === 3 && (
        <SpeakingModal
          onClose={onClose}
          bumpkinParts={NPC_WEARABLES.mayor}
          message={[
            {
              text: t("mayor.plaza.niceToMeetYou"), //`Nice to meet you ${username}!`,
            },
            {
              text: t("mayor.plaza.enjoyYourStay"), //"I hope you enjoy your stay in Sunflower Land! If you ever need me again, just come back to me!",
            },
          ]}
        />
      )}

      {tab === 4 && (
        <CloseButtonPanel bumpkinParts={NPC_WEARABLES.mayor}>
          <div className="flex flex-col gap-2 p-1 pb-2">
            <span>
              {t("mayor.paperworkComplete", {
                username: currentUsername ?? "",
              })}
            </span>
          </div>
          <Button
            onClick={() => {
              onClose();
              gameService.send({ type: "CONTINUE" });
            }}
          >
            {t("close")}
          </Button>
        </CloseButtonPanel>
      )}
    </>
  );
};
