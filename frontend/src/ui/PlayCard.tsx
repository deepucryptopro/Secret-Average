import { useState, type CSSProperties } from "react";
import { LockKeyhole, Minus, Plus, Zap } from "lucide-react";

interface PlayCardProps {
  roundId: number;
  hasOpenRound: boolean;
  gasless: boolean;
  playerCount: number;
  maxPlayers: number;
  secondsLeft: number;
  guess: number;
  durationMinutes: number;
  busy: boolean;
  onGuessChange: (value: number) => void;
  onDurationChange: (minutes: number) => void;
  onStartAndSubmit: () => void;
  onSubmitGuess: () => void;
  onJoinRoomCode: (code: string) => void;
}

export function PlayCard({
  roundId,
  hasOpenRound,
  gasless,
  playerCount,
  maxPlayers,
  guess,
  durationMinutes,
  busy,
  onGuessChange,
  onDurationChange,
  onStartAndSubmit,
  onSubmitGuess,
  onJoinRoomCode,
}: PlayCardProps) {
  const [roomInput, setRoomInput] = useState("");
  const clampedGuess = Math.max(0, Math.min(100, Number.isFinite(guess) ? Math.round(guess) : 0));

  function updateGuess(next: number) {
    const safe = Math.max(0, Math.min(100, Number.isFinite(next) ? Math.round(next) : 0));
    onGuessChange(safe);
  }

  const sliderStyle = { "--pct": `${clampedGuess}%` } as CSSProperties;

  return (
    <section className="stage-card">
      <div className="card-topbar">
        <div className="card-topbar-left">
          <span className="topbar-round">Round #{hasOpenRound ? roundId : roundId + 1}</span>
          <span className="topbar-sep" aria-hidden="true" />
          {gasless ? (
            <span style={{ color: "var(--accent)", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 4 }}>
              <Zap size={13} strokeWidth={1.75} aria-hidden="true" />
              0-fee signature
            </span>
          ) : (
            <span>{hasOpenRound ? `${playerCount}/${maxPlayers} players` : "1 MetaMask approval"}</span>
          )}
        </div>
      </div>

      <h1 className="stage-title">Make your move.</h1>
      <p className="stage-sub">Choose a number between 0 and 100. Nobody can see your guess.</p>

      {!hasOpenRound && (
        <div className="timer-row">
          <span className="field-label" id="round-timer-lbl">
            Round timer
          </span>
          <div className="timer-buttons" role="group" aria-labelledby="round-timer-lbl">
            {[2, 5, 10].map((mins) => (
              <button
                key={mins}
                type="button"
                className={`timer-btn ${durationMinutes === mins ? "is-selected" : ""}`}
                onClick={() => onDurationChange(mins)}
                disabled={busy}
                aria-pressed={durationMinutes === mins}
              >
                {mins} min
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="picker-panel">
        <span className="field-label">Your number</span>
        <div className="picker-top">
          <output key={clampedGuess} className="picker-big" htmlFor="guess-range-input" aria-live="polite">
            {clampedGuess}
          </output>

          <div className="stepper-box">
            <button
              type="button"
              className="stepper-btn"
              onClick={() => updateGuess(clampedGuess - 1)}
              disabled={busy || clampedGuess <= 0}
              aria-label="Decrease guess by 1"
            >
              <Minus size={16} strokeWidth={2} aria-hidden="true" />
            </button>
            <input
              id="guess-number-input"
              name="guessNumber"
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              step={1}
              value={clampedGuess}
              onChange={(e) => updateGuess(Number(e.target.value))}
              disabled={busy}
              aria-label="Exact number from 0 to 100"
              className="stepper-input"
            />
            <button
              type="button"
              className="stepper-btn"
              onClick={() => updateGuess(clampedGuess + 1)}
              disabled={busy || clampedGuess >= 100}
              aria-label="Increase guess by 1"
            >
              <Plus size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        </div>

        <input
          id="guess-range-input"
          type="range"
          min={0}
          max={100}
          step={1}
          value={clampedGuess}
          onChange={(e) => updateGuess(Number(e.target.value))}
          disabled={busy}
          aria-label="Guess slider from 0 to 100"
          className="gold-slider"
          style={sliderStyle}
        />
        <div className="scale-labels" aria-hidden="true">
          <span>0</span>
          <span>25</span>
          <span>50</span>
          <span>75</span>
          <span>100</span>
        </div>
      </div>

      <button
        className="btn-primary"
        type="button"
        onClick={hasOpenRound ? onSubmitGuess : onStartAndSubmit}
        disabled={busy}
      >
        <LockKeyhole size={16} strokeWidth={2} aria-hidden="true" />
        <span>{busy ? "Encrypting & locking…" : "Encrypt & lock guess"}</span>
      </button>

      <div className="join-divider">or join an existing round</div>
      <div className="input-row">
        <input
          id="join-room-input"
          name="roomCode"
          type="text"
          autoComplete="off"
          spellCheck={false}
          value={roomInput}
          onChange={(e) => setRoomInput(e.target.value)}
          placeholder="Paste room code (e.g. SA-4C16…)"
          disabled={busy}
          className="text-input"
          aria-label="Room code or invite link"
        />
        <button
          type="button"
          className="btn-secondary"
          onClick={() => {
            onJoinRoomCode(roomInput);
            setRoomInput("");
          }}
          disabled={busy || !roomInput.trim()}
        >
          Join
        </button>
      </div>
    </section>
  );
}
