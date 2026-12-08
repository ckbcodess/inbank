"use client";

import RuleChecklist from "@/components/auth/RuleChecklist";
import { useState } from "react";
import { Eye, EyeOff } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { PASSWORD_RULES, passwordMeetsRules } from "@/lib/auth-shared";

import { Field } from "@/components/ui/field";
/**
 * Password + confirm, with the Bank's rules as a quiet checklist (RuleChecklist). Shared by
 * activation, sign-up, migration and password reset, so they look the same and
 * can't enforce different standards.
 */

export function newPasswordReady(password: string, confirm: string): boolean {
  return passwordMeetsRules(password) && confirm.length > 0 && confirm === password;
}

interface NewPasswordFieldsProps {
  password: string;
  confirm: string;
  onPasswordChange: (value: string) => void;
  onConfirmChange: (value: string) => void;
  autoFocus?: boolean;
  /** Reset flows say "New password"; onboarding says "Password". */
  passwordLabel?: string;
  confirmLabel?: string;
}

export default function NewPasswordFields({
  password,
  confirm,
  onPasswordChange,
  onConfirmChange,
  autoFocus = false,
  passwordLabel = "Password",
  confirmLabel = "Confirm Password",
}: NewPasswordFieldsProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const mismatch = confirm.length > 0 && confirm !== password;

  return (
    <div className="flex flex-col gap-4">
      <PasswordInput
        id="new-password"
        label={passwordLabel}
        placeholder="Choose a strong password"
        value={password}
        onChange={onPasswordChange}
        shown={showPassword}
        onToggle={() => setShowPassword((s) => !s)}
        autoFocus={autoFocus}
      />

      <div className="flex flex-col gap-2">
        <PasswordInput
          id="confirm-password"
          label={confirmLabel}
          placeholder="Re-enter your password"
          value={confirm}
          onChange={onConfirmChange}
          shown={showConfirm}
          onToggle={() => setShowConfirm((s) => !s)}
          invalid={mismatch}
        />
        {mismatch && <p className="text-caption text-destructive">These don&apos;t match yet.</p>}
      </div>

      <RuleChecklist
        label="Password requirements"
        rules={PASSWORD_RULES.map((rule) => ({
          id: rule.id,
          label: rule.label,
          state: rule.test(password) ? "met" : "pending",
        }))}
      />
    </div>
  );
}

function PasswordInput({
  id,
  label,
  placeholder,
  value,
  onChange,
  shown,
  onToggle,
  autoFocus,
  invalid,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  shown: boolean;
  onToggle: () => void;
  autoFocus?: boolean;
  invalid?: boolean;
}) {
  return (
    <Field label={label} htmlFor={id}>
      <div className="relative">
        <Input
          id={id}
          type={shown ? "text" : "password"}
          autoComplete="new-password"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="pr-12"
          aria-invalid={invalid || undefined}
          autoFocus={autoFocus}
          required
        />
        <button
          type="button"
          onClick={onToggle}
          // Keeps the caret in the field while the password is shown or hidden.
          onMouseDown={(e) => e.preventDefault()}
          aria-label={shown ? "Hide password" : "Show password"}
          className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground transition-[color,background-color,scale] duration-hover after:absolute after:-inset-1 hover:bg-muted hover:text-foreground active:scale-95 cursor-pointer"
        >
          {shown ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
</Field>
  );
}
