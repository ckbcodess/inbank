"use client";

/**
 * Transaction Authorisation State Machine.
 * Payments are authorised with a 6-digit one-time code for every transaction, sent by SMS or read off the phone
 * with a shortcode. There is no transaction PIN. The PIN method stays only for login (`/login/verify-device`), which asks for it
 * with `useAuthorisation("pin")`.
 */

import { useEffect, useState } from "react";
import { OTP_LENGTH } from "@/components/auth/OtpInput";

export const PIN_LENGTH = 4;
export const RESEND_SECONDS = 30;
export const REGISTERED_PHONE = "+233 24 ∗∗∗ 3821";
/** USSD shortcode that shows a one-time code on the phone. Placeholder until the real code is issued. */
export const OTP_SHORTCODE = "*822*1*2#";

export type AuthMethod = "pin" | "otp";
export type AuthState = "entry" | "error" | "resent";

const blankPin = () => Array<string>(PIN_LENGTH).fill("");
const blankOtp = () => Array<string>(OTP_LENGTH).fill("");

export function useAuthorisation(initial: AuthMethod = "otp") {
  const [method, setMethod] = useState<AuthMethod>(initial);
  const [pin, setPinState] = useState<string[]>(blankPin);
  const [otp, setOtpState] = useState<string[]>(blankOtp);
  const [state, setState] = useState<AuthState>("entry");
  const [resend, setResend] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (resend <= 0) return;
    const t = window.setTimeout(() => setResend((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [resend]);

  const complete =
    method === "pin"
      ? pin.join("").length === PIN_LENGTH && pin.every(Boolean)
      : otp.join("").length === OTP_LENGTH && otp.every(Boolean);

  const setPin = (next: string[]) => {
    setPinState(next);
    setState((s) => (s === "entry" ? s : "entry"));
  };

  const setOtp = (next: string[]) => {
    setOtpState(next);
    setState((s) => (s === "entry" ? s : "entry"));
  };

  const switchMethod = (newMethod: AuthMethod) => {
    setMethod(newMethod);
    setState("entry");
    if (newMethod === "otp" && resend === 0) {
      setResend(RESEND_SECONDS);
      setState("resent");
    }
  };

  const reset = () => {
    setPinState(blankPin());
    setOtpState(blankOtp());
    setMethod(initial);
    setState("entry");
    setResend(RESEND_SECONDS);
  };

  const requestResend = () => {
    setResend(RESEND_SECONDS);
    setState("resent");
  };

  const verify = (override?: string | string[]): boolean => {
    let pinStr = pin.join("");
    let otpStr = otp.join("");
    if (override) {
      if (typeof override === "string") {
        if (method === "pin") pinStr = override;
        else otpStr = override;
      } else if (Array.isArray(override)) {
        if (method === "pin") pinStr = override.join("");
        else otpStr = override.join("");
      }
    }

    const isComplete =
      method === "pin"
        ? pinStr.length === PIN_LENGTH
        : otpStr.length === OTP_LENGTH;

    if (!isComplete) return false;

    if (method === "pin" && (pinStr === "000000" || pinStr === "0000")) {
      setState("error");
      setPinState(blankPin());
      return false;
    }
    if (method === "otp" && otpStr === "000000") {
      setState("error");
      setOtpState(blankOtp());
      return false;
    }
    return true;
  };

  return {
    method,
    setMethod: switchMethod,
    pin,
    setPin,
    otp,
    setOtp,
    state,
    resend,
    complete,
    reset,
    requestResend,
    verify,
  };
}
