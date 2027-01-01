import React, { useContext, useEffect, useRef, useState } from "react";

import { Button } from "components/ui/Button";
import { Label } from "components/ui/Label";
import { TextInput } from "components/ui/TextInput";
import letterIcon from "assets/icons/letter.png";
import { useAppTranslation } from "lib/i18n/useAppTranslations";
import { playActionSound } from "lib/utils/actionSounds";
import type { TranslationKeys } from "lib/i18n/dictionaries/types";
import { Context } from "../lib/Provider";
import { Loading } from "./Loading";
import {
  emailAuth,
  isEmailAddress,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  type EmailAuthError,
} from "../actions/emailAuth";

const ERROR_KEYS: Record<EmailAuthError, TranslationKeys> = {
  EMAIL_INVALID: "emailLogin.error.invalid",
  PASSWORD_TOO_SHORT: "emailLogin.passwordHint",
  PASSWORD_TOO_LONG: "emailLogin.error.tooLong",
  PASSWORD_TOO_COMMON: "emailLogin.error.weak",
  EMAIL_IN_USE: "emailLogin.error.inUse",
  EMAIL_USES_GOOGLE: "emailLogin.error.usesGoogle",
  EMAIL_LOGIN_FAILED: "emailLogin.error.failed",
  EMAIL_TOO_MANY_ATTEMPTS: "emailLogin.error.tooMany",
  UNKNOWN: "error.wentWrong",
};

/**
 * Email + password: creates an account on the signup screen, logs in to one
 * on the login screen. A real <form>, so browsers and password managers
 * offer to save and fill the password.
 */
export const EmailLogin: React.FC<{
  screen: "signup" | "signin";
  /**
   * The way back out of the form. Drawn here, not by the parent, so it is
   * gone while a request is in flight: the account may already exist by then.
   */
  header?: React.ReactNode;
}> = ({ screen, header }) => {
  const { t } = useAppTranslation();
  const { authService } = useContext(Context);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<TranslationKeys>();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isSignup = screen === "signup";

  // The request in flight. Back stays on screen while it runs, so leaving
  // the form cancels it: an answer that arrives later must not log in.
  const request = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => request.current?.abort(), []);

  /** Why the form can't be sent yet, if the player has got far enough to tell. */
  const problem = (): TranslationKeys | undefined => {
    if (!isEmailAddress(email)) return "emailLogin.error.invalid";
    if (!isSignup) return undefined;
    // Counted the way the server counts it.
    if ([...password.normalize("NFKC")].length < MIN_PASSWORD_LENGTH) {
      return "emailLogin.passwordHint";
    }
    if (password !== confirmation) return "emailLogin.error.mismatch";

    return undefined;
  };

  const isComplete =
    !!email && !!password && (!isSignup || !!confirmation) && !isSubmitting;

  const submit = async () => {
    if (!isComplete) return;

    const invalid = problem();
    if (invalid) {
      setError(invalid);
      playActionSound("refuse");
      return;
    }

    setError(undefined);
    setIsSubmitting(true);

    const controller = new AbortController();
    request.current = controller;

    const result = await emailAuth({
      screen,
      email,
      password,
      signal: controller.signal,
    });

    if (controller.signal.aborted) return;

    if (result.error) {
      setIsSubmitting(false);
      setError(ERROR_KEYS[result.error]);
      playActionSound("refuse");
      return;
    }

    authService.send({
      type: "EMAIL_AUTHENTICATED",
      data: { token: result.token },
    });
  };

  if (isSubmitting) return <Loading />;

  return (
    <>
      {header}
      <form
        className="flex flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="px-2 mb-2">
          <Label type="default" icon={letterIcon}>
            {t(
              isSignup ? "emailLogin.title.signup" : "emailLogin.title.signin",
            )}
          </Label>
        </div>
        <div className="flex flex-col gap-1 px-1">
          <TextInput
            type="email"
            name="email"
            autoComplete={isSignup ? "email" : "username"}
            placeholder={t("emailLogin.email")}
            value={email}
            maxLength={254}
            autoFocus
            onValueChange={(value) => {
              setEmail(value);
              setError(undefined);
            }}
            onEnter={submit}
          />
          <TextInput
            type="password"
            name="password"
            autoComplete={isSignup ? "new-password" : "current-password"}
            placeholder={t("emailLogin.password")}
            value={password}
            maxLength={MAX_PASSWORD_LENGTH}
            onValueChange={(value) => {
              setPassword(value);
              setError(undefined);
            }}
            onEnter={submit}
          />
          {isSignup && (
            <TextInput
              type="password"
              name="confirm-password"
              autoComplete="new-password"
              placeholder={t("emailLogin.confirmPassword")}
              value={confirmation}
              maxLength={MAX_PASSWORD_LENGTH}
              onValueChange={(value) => {
                setConfirmation(value);
                setError(undefined);
              }}
              onEnter={submit}
            />
          )}
        </div>
        <div className="px-2 my-2 flex flex-col gap-1">
          {error && <Label type="danger">{t(error)}</Label>}
          {isSignup && (
            <p className="text-xs">{t("emailLogin.passwordHint")}</p>
          )}
        </div>
        <Button type="submit" disabled={!isComplete}>
          {t(isSignup ? "emailLogin.title.signup" : "emailLogin.title.signin")}
        </Button>
      </form>
    </>
  );
};
