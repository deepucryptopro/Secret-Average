import { useState } from "react";
import { buildInviteLink, encodeRoomCode } from "../core/roomCode";
import { isBotAddress, type RoundPhase } from "../core/secretAverageClient";
import { formatCountdown, shortAddress } from "./format";

interface WaitingCardProps {
  contractAddress: string;
  roundId: number;
  phase: RoundPhase;
  players: string[];
  maxPlayers: number;
  minPlayers: number;
  secondsLeft: number;
  userAddress: string | null;
  userSubmitted: boolean;
  busy: boolean;
  onCloseRound: () => void;
  onFinishWithBot: () => void;
  onRevealResult: () => void;
  onPlayNewRound: () => void;
}

export function WaitingCard({
  contractAddress,
  roundId,
  phase,
  players,
  maxPlayers,
  minPlayers,
  secondsLeft,
  userAddress,
  userSubmitted,
  busy,
  onCloseRound,
  onFinishWithBot,
  onRevealResult,
  onPlayNewRound,
}: WaitingCardProps) {
  const [copiedType, setCopiedType] = useState<"code" | "link" | null>(null);

  const playerCount = players.length;
  const isTimeUp = secondsLeft <= 0;
  const isFull = playerCount >= maxPlayers;
  const hasEnoughPlayers = playerCount >= minPlayers;
  const canClose = phase === "open" && hasEnoughPlayers && (isTimeUp || isFull);
  const onlyOnePlayer = phase === "open" && playerCount === 1;
  const emptyAndExpired = phase === "open" && isTimeUp && playerCount === 0;

  const roomCode = encodeRoomCode(contractAddress, roundId);
  const inviteLink = buildInviteLink(contractAddress, roundId);

  function copyText(text: string, kind: "code" | "link") {
    if (!text || typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedType(kind);
      window.setTimeout(() => setCopiedType(null), 2000);
    });
  }

  return (
    <section className="card main-card">
      <div className="meta-row">
        <span className="pill">Round #{roundId}</span>
        <span className="pill">
          Players: {playerCount} / {maxPlayers}
        </span>
        <span className="pill">{isTimeUp ? "Time's up" : `Time left: ${formatCountdown(secondsLeft)}`}</span>
      </div>

      {userSubmitted && <div className="notice success">Your guess is encrypted and locked.</div>}

      <h1>{phase === "closed" ? "Ready to reveal winner" : "Waiting for round to close"}</h1>
      <p className="lead">
        {phase === "closed"
          ? "The round is closed. Click below to fetch the Zama decryption proof and publish the winner."
          : emptyAndExpired
            ? "No players joined before the timer ended."
            : "All guesses, the group sum, and the average stay encrypted on-chain permanently."}
      </p>

      {phase === "open" && !isTimeUp && !isFull && roomCode && (
        <div className="invite-box">
          <div className="invite-header">
            <span className="invite-title">Invite a friend to this room</span>
            <span className="invite-sub">Anyone with this code or link can join Round #{roundId}</span>
          </div>
          <code className="room-code-display">{roomCode}</code>
          <div className="invite-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => copyText(roomCode, "code")}
            >
              {copiedType === "code" ? "Copied code!" : "Copy room code"}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => copyText(inviteLink, "link")}
            >
              {copiedType === "link" ? "Copied link!" : "Copy invite link"}
            </button>
          </div>
        </div>
      )}

      <ul className="players-list" aria-label="Submitted players">
        {players.length === 0 ? (
          <li className="player-row muted">No players submitted yet.</li>
        ) : (
          players.map((addr, idx) => {
            const isBot = isBotAddress(addr);
            const isYou = userAddress && addr.toLowerCase() === userAddress.toLowerCase();
            return (
              <li key={addr} className="player-row">
                <span>
                  #{idx + 1} · {isBot ? "Encrypted Bot 🤖" : shortAddress(addr)}{" "}
                  {isYou ? <strong>(You)</strong> : null}
                </span>
                <span className="hidden-badge">Hidden 🔒</span>
              </li>
            );
          })
        )}
      </ul>

      {phase === "closed" ? (
        <button className="btn-primary" type="button" onClick={onRevealResult} disabled={busy}>
          {busy ? "Decrypting & revealing..." : "Reveal winner"}
        </button>
      ) : emptyAndExpired ? (
        <button className="btn-primary" type="button" onClick={onPlayNewRound} disabled={busy}>
          Play new round
        </button>
      ) : onlyOnePlayer ? (
        <>
          <button className="btn-primary" type="button" onClick={onFinishWithBot} disabled={busy}>
            {busy ? "Adding bot & closing..." : "Finish with Encrypted Bot"}
          </button>
          <p className="hint">
            Waiting for someone with your room code? Or click above to finish solo vs Encrypted Bot right now.
          </p>
        </>
      ) : (
        <>
          <button className="btn-primary" type="button" onClick={onCloseRound} disabled={busy || !canClose}>
            {busy ? "Closing round..." : "Close round"}
          </button>
          {!canClose && (
            <p className="hint">
              {!hasEnoughPlayers
                ? `Need at least ${minPlayers} players before closing.`
                : "You can close the round when the countdown reaches 00:00 or 8 players join."}
            </p>
          )}
        </>
      )}
    </section>
  );
}
