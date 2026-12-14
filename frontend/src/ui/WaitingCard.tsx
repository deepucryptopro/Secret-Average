import { useState } from "react";
import { ArrowRight, Bot, Check, Circle, Copy, Cpu, Link2, LockKeyhole, ShieldCheck, Timer } from "lucide-react";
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

  const visibleSlotsCount = Math.min(maxPlayers, Math.max(4, playerCount + 2));
  const emptyRowsCount = Math.max(0, visibleSlotsCount - playerCount);
  const hiddenExtraSlots = Math.max(0, maxPlayers - visibleSlotsCount);

  function copyText(text: string, kind: "code" | "link") {
    if (!text || typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedType(kind);
      window.setTimeout(() => setCopiedType(null), 2000);
    });
  }

  return (
    <section className="stage-card">
      <div className="card-topbar">
        <div className="card-topbar-left">
          <span className="topbar-round">Round #{roundId}</span>
          <span className="topbar-sep" aria-hidden="true" />
          <span>
            <strong style={{ color: "var(--text-primary)", fontFamily: "var(--font-mono)" }}>{playerCount}</strong>/{maxPlayers} players
          </span>
        </div>
        <span className="topbar-timer">
          <Timer size={15} strokeWidth={1.9} aria-hidden="true" />
          <span>{phase === "closed" ? "Closed" : formatCountdown(secondsLeft)}</span>
        </span>
      </div>

      <div className="stage-title-row">
        <LockKeyhole size={26} strokeWidth={1.9} className="stage-title-icon" aria-hidden="true" />
        <h1 className="stage-title">
          {phase === "closed" ? "Ready to verify winner." : "Your move is locked."}
        </h1>
      </div>
      <p className="stage-sub">
        {phase === "closed"
          ? "The round is closed. Fetch the Zama KMS proof to verify and publish the winner."
          : emptyAndExpired
            ? "No players joined before the timer ended."
            : "Waiting for the round to close. All guesses stay encrypted on-chain."}
      </p>

      <div className="waiting-head-row">
        <strong>Players in this round</strong>
        {phase === "open" && !isTimeUp && !isFull && roomCode && (
          <button type="button" className="btn-link" onClick={() => copyText(inviteLink, "link")}>
            {copiedType === "link" ? "Invite link copied" : "Invite more players"}
          </button>
        )}
      </div>

      <ul className="player-rows" aria-label="Players in this round">
        {players.map((addr, idx) => {
          const isBot = isBotAddress(addr);
          const isYou = Boolean(userAddress && addr.toLowerCase() === userAddress.toLowerCase());
          return (
            <li key={addr} className={`p-row ${isYou ? "is-you" : ""}`}>
              <span className="p-row-left">
                {isBot ? (
                  <Bot size={15} strokeWidth={1.85} aria-hidden="true" />
                ) : (
                  <LockKeyhole size={15} strokeWidth={1.85} aria-hidden="true" />
                )}
                <span className="p-addr" translate={isBot ? undefined : "no"}>
                  {isBot ? "Encrypted Bot" : isYou ? shortAddress(addr) : `Encrypted Player #${idx + 1}`}
                </span>
                {isYou && <span className="p-you-tag">You</span>}
              </span>
              <span className="p-encrypted">
                <LockKeyhole size={12} strokeWidth={1.9} aria-hidden="true" />
                <span>Encrypted</span>
              </span>
            </li>
          );
        })}

        {Array.from({ length: emptyRowsCount }, (_, i) => (
          <li key={`empty-${i}`} className="p-row is-waiting">
            <span className="p-row-left">
              <Circle size={13} strokeWidth={1.6} aria-hidden="true" />
              <span>Waiting for player…</span>
            </span>
          </li>
        ))}
      </ul>

      {hiddenExtraSlots > 0 && (
        <p className="p-more-note">+{hiddenExtraSlots} more open slots in this round (max {maxPlayers})</p>
      )}

      {phase === "open" && !isTimeUp && !isFull && roomCode && (
        <>
          <div className="room-code-inline" translate="no">
            {roomCode}
          </div>
          <div className="invite-bar">
            <button type="button" className="btn-secondary" onClick={() => copyText(roomCode, "code")}>
              {copiedType === "code" ? (
                <Check size={15} strokeWidth={2} aria-hidden="true" />
              ) : (
                <Copy size={15} strokeWidth={1.8} aria-hidden="true" />
              )}
              <span>{copiedType === "code" ? "Copied code" : "Copy room code"}</span>
            </button>
            <button type="button" className="btn-secondary" onClick={() => copyText(inviteLink, "link")}>
              {copiedType === "link" ? (
                <Check size={15} strokeWidth={2} aria-hidden="true" />
              ) : (
                <Link2 size={15} strokeWidth={1.8} aria-hidden="true" />
              )}
              <span>{copiedType === "link" ? "Copied link" : "Copy invite link"}</span>
            </button>
          </div>
        </>
      )}

      {phase === "closed" ? (
        <button className="btn-primary" type="button" onClick={onRevealResult} disabled={busy}>
          <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />
          <span>{busy ? "Verifying winner…" : "Reveal verified winner"}</span>
        </button>
      ) : emptyAndExpired ? (
        <button className="btn-primary" type="button" onClick={onPlayNewRound} disabled={busy}>
          <span>Play another round</span>
          <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
        </button>
      ) : onlyOnePlayer ? (
        <button className="btn-primary" type="button" onClick={onFinishWithBot} disabled={busy}>
          <Bot size={16} strokeWidth={2} aria-hidden="true" />
          <span>{busy ? "Adding bot & closing…" : "Finish with Encrypted Bot"}</span>
        </button>
      ) : (
        <button className="btn-primary" type="button" onClick={onCloseRound} disabled={busy || !canClose}>
          <Cpu size={16} strokeWidth={2} aria-hidden="true" />
          <span>
            {busy
              ? "Closing round…"
              : canClose
                ? "Close round"
                : `Close round (wait for ${isTimeUp ? "2 players" : "timer"})`}
          </span>
        </button>
      )}
    </section>
  );
}
