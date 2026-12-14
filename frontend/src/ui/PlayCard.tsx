import { useState, type CSSProperties } from "react";
import { formatCountdown } from "./format";
import { BoltIcon, ClockIcon, LockIcon, MinusIcon, PlusIcon, UsersIcon } from "./Icons";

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
  const clampedGuess = Math.max(0, Math.min(100, Number.isFinite(guess) ? Math.round(guess) : 0));

  function updateGuess(next: number) {
    const safe = Math.max(0, Math.min(100, Number.isFinite(next) ? Math.round(next) : 0));
    onGuessChange(safe);
  }

  const sliderStyle = { "--pct": `${clampedGuess}%` } as CSSProperties;

  return (
    <section className="game-stage">
      <div className="meta-strip">
        {hasOpenRound ? (
          <>
            <span className="meta-stat">
              Round <strong>#{roundId}</strong>
            </span>
            <span className="meta-stat">
              <UsersIcon width={15} height={15} />
              <strong>
                {playerCount}/{maxPlayers}
              </strong>{" "}
              players
            </span>
            <span className="meta-stat">
              <ClockIcon width={15} height={15} />
              <strong>{formatCountdown(secondsLeft)}</strong> left
            </span>
            {gasless && (
              <span className="meta-stat is-accent">
                <BoltIcon width={14} height={14} />
                0-fee mode
              </span>
            )}
          </>
        ) : (
          <>
            <span className="meta-stat">
              New round <strong>#{roundId + 1}</strong>
            </span>
            <span className={`meta-stat ${gasless ? "is-accent" : ""}`}>
              {gasless ? (
                <>
                  <BoltIcon width={14} height={14} />
                  Gasless (0 ETH fee)
                </>
              ) : (
                "1 MetaMask approval"
              )}
            </span>
          </>
        )}
      </div>

      <div className="stage-header">
        <h2 className="stage-title">Pick your secret guess</h2>
        <p className="stage-lead">
          {gasless
            ? "Choose a whole number from 0 to 100. You will sign one free message — zero gas fees."
            : hasOpenRound
              ? "Choose any whole number from 0 to 100. It is encrypted before leaving your browser."
              : "Choose your secret number and round timer. Starting the round and locking your guess happen in one MetaMask approval."}
        </p>
      </div>

      {!hasOpenRound && (
        <div>
          <span className="field-label" id="duration-label">
            Round timer
          </span>
          <div className="duration-row" role="group" aria-labelledby="duration-label">
            {[2, 5, 10].map((mins) => (
              <button
                key={mins}
                type="button"
                className={`chip ${durationMinutes === mins ? "is-selected" : ""}`}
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

      <div className="dial-section">
        <div className="dial-top">
          <div className="dial-readout-group">
            <span className="dial-caption">Selected number</span>
            <output className="dial-readout" htmlFor="guess-range-input" aria-live="polite">
              {clampedGuess}
            </output>
          </div>

          <div className="dial-controls">
            <button
              type="button"
              className="step-btn"
              onClick={() => updateGuess(clampedGuess - 1)}
              disabled={busy || clampedGuess <= 0}
              aria-label="Decrease guess by 1"
            >
              <MinusIcon width={16} height={16} />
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
              className="number-input"
            />
            <button
              type="button"
              className="step-btn"
              onClick={() => updateGuess(clampedGuess + 1)}
              disabled={busy || clampedGuess >= 100}
              aria-label="Increase guess by 1"
            >
              <PlusIcon width={16} height={16} />
            </button>
          </div>
        </div>

        <div className="slider-wrap">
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
            className="guess-slider"
            style={sliderStyle}
          />
          <div className="ruler-ticks" aria-hidden="true">
            <span>0</span>
            <span>25</span>
            <span>50</span>
            <span>75</span>
            <span>100</span>
          </div>
        </div>
        <p className="ruler-hint">
          If everyone guesses randomly around 50, two-thirds of the average starts near 33 — then drops lower as players
          think ahead.
        </p>
      </div>

      <button
        className="btn-primary"
        type="button"
        onClick={hasOpenRound ? onSubmitGuess : onStartAndSubmit}
        disabled={busy}
      >
        <LockIcon width={16} height={16} />
        <span>
          {busy
            ? "Encrypting and sending…"
            : hasOpenRound
              ? "Lock in my secret guess"
              : "Start & lock in my secret guess"}
        </span>
      </button>

      <div className="secondary-section">
        <label htmlFor="join-room-input" className="field-label">
          Or join a friend’s room code
        </label>
        <div className="input-row">
          <input
            id="join-room-input"
            name="roomCode"
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={roomInput}
            onChange={(e) => setRoomInput(e.target.value)}
            placeholder="Paste SA-… room code or invite link"
            disabled={busy}
            className="text-input"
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
      </div>
    </section>
  );
}
