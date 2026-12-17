"use client";

import { QuantityInput } from "./QuantityInput";
import { Icon } from "./ui/icons";

interface StepperProps {
  value: number;
  min: number;
  onStep: (value: number) => void;
  /** e.g. "Copies needed" */
  label: string;
}

/** A full-size - n + control, for popouts and forms. */
export function Stepper({ value, min, onStep, label }: StepperProps) {
  const name = label.toLowerCase();
  return (
    <div role="group" aria-label={label} className="inline-flex items-center rounded-lg border border-line-strong bg-ink">
      <button
        type="button"
        onClick={() => onStep(Math.max(min, value - 1))}
        disabled={value <= min}
        aria-label={`Decrease ${name}`}
        className="btn btn-bare btn-icon"
      >
        <Icon name="minus" className="h-4 w-4" />
      </button>
      <QuantityInput
        value={value}
        min={min}
        onCommit={onStep}
        label={label}
        className="h-9 w-11 bg-transparent text-base font-semibold touch:h-11"
      />
      <button
        type="button"
        onClick={() => onStep(value + 1)}
        aria-label={`Increase ${name}`}
        className="btn btn-bare btn-icon"
      >
        <Icon name="plus" className="h-4 w-4" />
      </button>
    </div>
  );
}
