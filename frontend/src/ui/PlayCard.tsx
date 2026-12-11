import { useState } from "react";
import { formatCountdown } from "./format";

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
  secondsLeft,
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

  return (
    <section className="card main-card">
      {hasOpenRound ? (
        <div className="meta-row">
          <span className="pill">Round #{roundId}</span>
          <span className="pill">
            Players: {playerCount} / {maxPlayers}
          </span>
          <span className="pill">Time left: {formatCountdown(secondsLeft)}</span>
          {gasless && <span className="pill">⚡ 0-Fee</span>}
        </div>
      ) : (
        <div className="meta-row">
          <span className="pill">New Round #{roundId + 1}</span>
          <span className="pill">{gasless ? "⚡ Gasless (0 ETH fee)" : "1-Click Start & Guess"}</span>
        </div>
      )}

      <h1>Pick your secret guess</h1>
      <p className="lead">
        {gasless
          ? "Pick your secret number (0–100). You will only sign a free message — 0 gas fees."
          : hasOpenRound
            ? "Choose any whole number from 0 to 100. Only you know your number."
            : "Pick your secret number (0–100) and round timer. Starting and locking happen in 1 MetaMask approval."}
      </p>

      {!hasOpenRound && (
        <div className="duration-row" role="group" aria-label="Round duration">
          {[2, 5, 10].map((mins) => (
            <button
              key={mins}
              type="button"
              className={`chip ${durationMinutes === mins ? "is-selected" : ""}`}
              onClick={() => onDurationChange(mins)}
              disabled={busy}
            >
              {mins} min
            </button>
          ))}
        </div>
      )}

      <div className="picker-box">
        <div className="picker-display" aria-live="polite">
          {guess}
        </div>

        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={guess}
          onChange={(e) => onGuessChange(Number(e.target.value))}
          disabled={busy}
          aria-label="Guess slider from 0 to 100"
          className="guess-slider"
        />

        <div className="picker-number-row">
          <label htmlFor="guess-number-input">Exact number (0–100):</label>
          <input
            id="guess-number-input"
            type="number"
            min={0}
            max={100}
            step={1}
            value={guess}
            onChange={(e) => onGuessChange(Number(e.target.value))}
            disabled={busy}
            className="number-input"
          />
        </div>
      </div>

      <button
        className="btn-primary"
        type="button"
        onClick={hasOpenRound ? onSubmitGuess : onStartAndSubmit}
        disabled={busy}
      >
        {busy
          ? "Encrypting & sending..."
          : hasOpenRound
            ? "Lock in my secret guess"
            : "Start & lock in my secret guess"}
      </button>

      <div className="divider">or join a friend&apos;s room code</div>
      <div className="input-row">
        <input
          type="text"
          value={roomInput}
          onChange={(e) => setRoomInput(e.target.value)}
          placeholder="Paste SA-... room code or invite link"
          disabled={busy}
          className="text-input"
          aria-label="Join room code"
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
