import { ArrowRight, ArrowUpRight, Bot, ChevronDown, Info, LockKeyhole, ShieldCheck, Trophy } from "lucide-react";
import { isBotAddress } from "../core/secretAverageClient";
import { shortAddress } from "./format";

interface ResultCardProps {
  roundId: number;
  winner: string;
  players: string[];
  userAddress: string | null;
  contractAddress: string | null;
  busy: boolean;
  onPlayNewRound: () => void;
}

export function ResultCard({
  roundId,
  winner,
  players,
  userAddress,
  contractAddress,
  busy,
  onPlayNewRound,
}: ResultCardProps) {
  const youWon = Boolean(userAddress && winner.toLowerCase() === userAddress.toLowerCase());
  const botWon = isBotAddress(winner);
  const etherscanUrl = contractAddress ? `https://sepolia.etherscan.io/address/${contractAddress}` : null;
  const winnerUrl = !botWon && winner ? `https://sepolia.etherscan.io/address/${winner}` : etherscanUrl;

  return (
    <section className="stage-card">
      <div className="card-topbar">
        <div className="card-topbar-left">
          <span className="topbar-round">Round #{roundId}</span>
          <span className="topbar-sep" aria-hidden="true" />
          <span>{players.length} players</span>
          <span className="topbar-sep" aria-hidden="true" />
          <span className="topbar-verified">
            <ShieldCheck size={14} strokeWidth={2} aria-hidden="true" />
            <span>KMS verified</span>
          </span>
        </div>
      </div>

      <div className="result-hero">
        <div className={`trophy-box ${youWon ? "" : "is-other"}`} aria-hidden="true">
          {botWon ? <Bot size={64} strokeWidth={1.5} /> : <Trophy size={64} strokeWidth={1.5} />}
        </div>

        <div className="result-copy">
          <h1 className="stage-title">{youWon ? "You cracked the average." : "Round complete."}</h1>
          <p className="stage-sub" style={{ marginTop: 0 }}>
            The closest to two-thirds of the group average wins.
          </p>

          <div className={`winner-box ${youWon ? "" : "is-other"}`}>
            <div className="winner-box-left">
              <span className="winner-box-label">
                {youWon ? "Winning wallet (You)" : botWon ? "Winning player (Bot)" : "Winning wallet"}
              </span>
              <strong className="winner-box-addr" translate={botWon ? undefined : "no"}>
                {botWon ? "Encrypted Bot" : shortAddress(winner)}
              </strong>
            </div>
            {winnerUrl && (
              <a
                className="winner-explorer-btn"
                href={winnerUrl}
                target="_blank"
                rel="noreferrer"
                aria-label="Inspect winning address on Sepolia Etherscan"
              >
                <ArrowUpRight size={15} strokeWidth={1.9} aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      </div>

      <div className="result-metrics">
        <div className="rm-item">
          <LockKeyhole size={16} strokeWidth={1.85} aria-hidden="true" />
          <div className="rm-copy">
            <span className="rm-label">Group average</span>
            <span className="rm-val">Encrypted</span>
          </div>
        </div>
        <div className="rm-item">
          <LockKeyhole size={16} strokeWidth={1.85} aria-hidden="true" />
          <div className="rm-copy">
            <span className="rm-label">Target (2/3 of average)</span>
            <span className="rm-val">Encrypted</span>
          </div>
        </div>
        <div className="rm-item">
          <ShieldCheck size={16} strokeWidth={1.85} aria-hidden="true" />
          <div className="rm-copy">
            <span className="rm-label">Computation</span>
            <span className="rm-val">Verified by KMS</span>
          </div>
        </div>
      </div>

      <details className="proof-card">
        <summary className="proof-summary">
          <span className="proof-sum-left">
            <Info size={16} strokeWidth={1.8} aria-hidden="true" />
            <span className="proof-sum-copy">
              <strong>Proof, not trust.</strong>
              <span>
                The winner was computed on-chain by Zama FHEVM using encrypted math. Individual guesses, the group sum,
                and the average remain private.
              </span>
            </span>
          </span>
          <ChevronDown size={17} strokeWidth={1.8} className="proof-chevron" aria-hidden="true" />
        </summary>
        <div className="proof-expanded">
          <div>
            Ranking formula: <code className="mono-chip" translate="no">Dᵢ = |3n·xᵢ − 2S|</code> (ties break to the
            earliest submitter).
          </div>
          <div>
            Zama KMS signs the single <code className="mono-chip" translate="no">winnerIndex</code> handle, verified
            on-chain via <code className="mono-chip" translate="no">FHE.checkSignatures(…)</code>.
          </div>
          {etherscanUrl && (
            <a className="modal-link" style={{ marginTop: 4 }} href={etherscanUrl} target="_blank" rel="noreferrer">
              <span>Inspect Sepolia contract</span>
              <ArrowUpRight size={13} strokeWidth={1.8} aria-hidden="true" />
            </a>
          )}
        </div>
      </details>

      <button className="btn-primary" type="button" onClick={onPlayNewRound} disabled={busy}>
        <span>Play another round</span>
        <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
      </button>
    </section>
  );
}
