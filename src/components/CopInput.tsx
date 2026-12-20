"use client";

import { formatCopNumber, parseCopInput } from "@/domain/currency";

interface CopInputProps {
  id?: string;
  name?: string;
  value: number | null;
  onValueChange: (value: number | null) => void;
  allowEmpty?: boolean;
  max?: number;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}

const DEFAULT_INPUT_CLASS =
  "w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-7 pr-3.5 text-sm font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:disabled:bg-slate-900 dark:disabled:text-slate-500";

export function CopInput({
  id,
  name,
  value,
  onValueChange,
  allowEmpty = false,
  max = 10_000_000,
  placeholder,
  disabled = false,
  className,
  ariaLabel,
}: CopInputProps) {
  const displayValue = value === null ? "" : formatCopNumber(value);

  function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    const parsed = parseCopInput(event.target.value, max);
    if (parsed === null) {
      onValueChange(allowEmpty ? null : 0);
      return;
    }
    onValueChange(parsed);
  }

  function handleFocus(event: React.FocusEvent<HTMLInputElement>) {
    if (value === 0) {
      event.currentTarget.select();
    }
  }

  return (
    <div className="relative">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 flex select-none items-center pl-3 text-sm font-medium text-slate-400 dark:text-slate-500"
      >
        $
      </span>
      <input
        id={id}
        name={name}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={displayValue}
        onChange={handleChange}
        onFocus={handleFocus}
        placeholder={placeholder}
        disabled={disabled}
        aria-label={ariaLabel}
        className={className ?? DEFAULT_INPUT_CLASS}
      />
    </div>
  );
}
