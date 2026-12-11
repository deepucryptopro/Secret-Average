export type UiStep = "connect" | "play" | "waiting" | "result";

const STEPS: { key: UiStep; label: string }[] = [
  { key: "connect", label: "Connect" },
  { key: "play", label: "Play" },
  { key: "waiting", label: "Waiting" },
  { key: "result", label: "Result" },
];

interface StepBarProps {
  currentStep: UiStep;
}

export function StepBar({ currentStep }: StepBarProps) {
  const activeIndex = STEPS.findIndex((s) => s.key === currentStep);

  return (
    <nav aria-label="Game progress" className="step-bar">
      {STEPS.map((step, index) => {
        const isActive = index === activeIndex;
        const isDone = index < activeIndex;
        return (
          <div
            key={step.key}
            className={`step-item ${isActive ? "is-active" : ""} ${isDone ? "is-done" : ""}`}
          >
            <span className="step-number">{index + 1}</span>
            <span className="step-label">{step.label}</span>
          </div>
        );
      })}
    </nav>
  );
}
