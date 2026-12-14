import { CheckIcon } from "./Icons";

export type UiStep = "connect" | "play" | "waiting" | "result";

const STEPS: { key: UiStep; label: string; desc: string }[] = [
  { key: "connect", label: "Connect", desc: "Wallet on Sepolia" },
  { key: "play", label: "Play", desc: "Encrypt guess (0–100)" },
  { key: "waiting", label: "Waiting", desc: "Invite or add bot" },
  { key: "result", label: "Result", desc: "KMS-verified winner" },
];

interface StepBarProps {
  currentStep: UiStep;
}

export function StepBar({ currentStep }: StepBarProps) {
  const activeIndex = Math.max(0, STEPS.findIndex((s) => s.key === currentStep));

  return (
    <nav aria-label="Game progress" className="step-bar">
      <div className="step-track" aria-hidden="true">
        <div className={`step-track-fill is-p${activeIndex}`} />
      </div>
      {STEPS.map((step, index) => {
        const isActive = index === activeIndex;
        const isDone = index < activeIndex;
        return (
          <div
            key={step.key}
            className={`step-item ${isActive ? "is-active" : ""} ${isDone ? "is-done" : ""}`}
            aria-current={isActive ? "step" : undefined}
          >
            <span className="step-marker" aria-hidden="true">
              {isDone ? <CheckIcon width={13} height={13} strokeWidth={2.25} /> : index + 1}
            </span>
            <span className="step-meta">
              <span className="step-label">{step.label}</span>
              <span className="step-desc">{step.desc}</span>
            </span>
          </div>
        );
      })}
    </nav>
  );
}
