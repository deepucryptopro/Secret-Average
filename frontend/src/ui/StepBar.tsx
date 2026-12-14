import { Check } from "lucide-react";

export type UiStep = "connect" | "play" | "waiting" | "result";

const STEPS: { key: UiStep; label: string; sub: string }[] = [
  { key: "connect", label: "Connect", sub: "Wallet connected" },
  { key: "play", label: "Play", sub: "Pick your number" },
  { key: "waiting", label: "Waiting", sub: "Other players join" },
  { key: "result", label: "Result", sub: "KMS-verified winner" },
];

interface StepBarProps {
  currentStep: UiStep;
}

export function StepBar({ currentStep }: StepBarProps) {
  const activeIndex = Math.max(0, STEPS.findIndex((s) => s.key === currentStep));

  return (
    <nav aria-label="Game progress" className="step-bar">
      <div className="step-line" aria-hidden="true">
        <div className={`step-line-fill is-p${activeIndex}`} />
      </div>
      {STEPS.map((step, index) => {
        const isActive = index === activeIndex;
        const isDone = index < activeIndex;
        return (
          <div
            key={step.key}
            className={`step-node ${isActive ? "is-active" : ""} ${isDone ? "is-done" : ""}`}
            aria-current={isActive ? "step" : undefined}
          >
            <span className="step-circle" aria-hidden="true">
              {isDone || (isActive && step.key === "play") ? (
                <Check size={14} strokeWidth={2.5} />
              ) : (
                index + 1
              )}
            </span>
            <span className="step-copy">
              <span className="step-label">{step.label}</span>
              <span className="step-sub">{step.sub}</span>
            </span>
          </div>
        );
      })}
    </nav>
  );
}
