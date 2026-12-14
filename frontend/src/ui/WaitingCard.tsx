import { useState } from "react";
import { buildInviteLink, encodeRoomCode } from "../core/roomCode";
import { isBotAddress, type RoundPhase } from "../core/secretAverageClient";
import { formatCountdown, shortAddress } from "./format";
import { BotIcon, CheckIcon, ClockIcon, CopyIcon, LockIcon, ShieldCheckIcon, UsersIcon } from "./Icons";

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
    <section className="game-stage">
      <div className="meta-strip">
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
          <strong>{isTimeUp ? "Time’s up" : formatCountdown(secondsLeft)}</strong>
        </span>
      </div>

      {userSubmitted && (
        <div className="notice success" role="status" aria-live="polite">
          <CheckIcon />
          <span>Your guess is encrypted and locked on Sepolia.</span>
        </div>
      )}

      <div className="stage-header">
        <h2 className="stage-title">
          {phase === "closed" ? "Ready to reveal winner" : "Waiting for round to close"}
        </h2>
        <p className="stage-lead">
          {phase === "closed"
            ? "Encrypted scoring is complete. Fetch the Zama KMS proof to verify and publish the winner."
            : emptyAndExpired
              ? "No players joined before the timer ended."
              : "All guesses, the group sum, and the average stay encrypted on-chain permanently."}
        </p>
      </div>

      {phase === "open" && !isTimeUp && !isFull && roomCode && (
        <div className="invite-section">
          <div className="invite-head">
            <span className="invite-title">Invite a player to this round</span>
            <span className="invite-sub">Anyone with this code or link can join Round #{roundId}.</span>
          </div>
          <code className="room-code-display" translate="no">
            {roomCode}
          </code>
          <div className="invite-actions">
            <button type="button" className="btn-secondary" onClick={() => copyText(roomCode, "code")}>
              {copiedType === "code" ? <CheckIcon width={15} height={15} /> : <CopyIcon width={15} height={15} />}
              <span>{copiedType === "code" ? "Copied code" : "Copy room code"}</span>
            </button>
            <button type="button" className="btn-secondary" onClick={() => copyText(inviteLink, "link")}>
              {copiedType === "link" ? <CheckIcon width={15} height={15} /> : <CopyIcon width={15} height={15} />}
              <span>{copiedType === "link" ? "Copied link" : "Copy invite link"}</span>
            </button>
          </div>
        </div>
      )}

      <div className="ledger-head">
        <span>Submitted players</span>
        <span>Status</span>
      </div>
      <ul className="players-list" aria-label="Submitted players">
        {players.length === 0 ? (
          <li className="player-row is-empty">No players submitted yet.</li>
        ) : (
          players.map((addr, idx) => {
            const isBot = isBotAddress(addr);
            const isYou = Boolean(userAddress && addr.toLowerCase() === userAddress.toLowerCase());
            return (
              <li key={addr} className="player-row">
                <span className="player-identity">
                  <span className="player-idx">#{idx + 1}</span>
                  <span className={`player-addr ${isBot ? "is-bot" : ""}`} translate={isBot ? undefined : "no"}>
                    {isBot ? (
                      <>
                        <BotIcon width={15} height={15} />
                        Encrypted Bot
                      </>
                    ) : (
                      shortAddress(addr)
                    )}
                  </span>
                  {isYou && <span className="you-tag">You</span>}
                </span>
                <span className="hidden-badge">
                  <LockIcon width={13} height={13} />
                  Encrypted
                </span>
              </li>
            );
          })
        )}
      </ul>

      {phase === "closed" ? (
        <button className="btn-primary" type="button" onClick={onRevealResult} disabled={busy}>
          <ShieldCheckIcon width={16} height={16} />
          <span>{busy ? "Decrypting and verifying…" : "Reveal winner"}</span>
        </button>
      ) : emptyAndExpired ? (
        <button className="btn-primary" type="button" onClick={onPlayNewRound} disabled={busy}>
          Play new round
        </button>
      ) : onlyOnePlayer ? (
        <>
          <button className="btn-primary" type="button" onClick={onFinishWithBot} disabled={busy}>
            <BotIcon width={16} height={16} />
            <span>{busy ? "Adding bot and closing…" : "Finish with Encrypted Bot"}</span>
          </button>
          <p className="hint">
            Share the room code above to wait for another player, or close solo against the encrypted on-chain bot now.
          </p>
        </>
      ) : (
        <>
          <button className="btn-primary" type="button" onClick={onCloseRound} disabled={busy || !canClose}>
            {busy ? "Closing round…" : "Close round"}
          </button>
          {!canClose && (
            <p className="hint">
              {!hasEnoughPlayers
                ? `Need at least ${minPlayers} players before closing.`
                : "Close the round once the timer hits 00:00 or 8 players join."}
            </p>
          )}
        </>
      )}
    </section>
  );
}
