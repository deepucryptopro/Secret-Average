import { isBotAddress } from "../core/secretAverageClient";
import { shortAddress } from "./format";
import { BotIcon, ExternalLinkIcon, LockIcon, ShieldCheckIcon, UsersIcon } from "./Icons";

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

  return (
    <section className="game-stage">
      <div className="meta-strip">
        <span className="meta-stat">
          Round <strong>#{roundId}</strong>
        </span>
        <span className="meta-stat">
          <UsersIcon width={15} height={15} />
          <strong>{players.length}</strong> players
        </span>
        <span className="meta-stat is-accent">
          <ShieldCheckIcon width={15} height={15} />
          KMS verified
        </span>
      </div>

      <div className="stage-header">
        <h2 className="stage-title">{youWon ? `You won Round #${roundId}` : `Round #${roundId} result`}</h2>
      </div>

      <div className="winner-panel">
        <span className="winner-label">
          {youWon ? "Winning wallet (You)" : botWon ? "Winning player (On-chain bot)" : "Winning wallet"}
        </span>
        <strong className="winner-address" translate={botWon ? undefined : "no"}>
          {botWon ? (
            <>
              <BotIcon width={24} height={24} />
              Encrypted Bot
            </>
          ) : (
            shortAddress(winner)
          )}
        </strong>
        <span className="winner-full" translate={botWon ? undefined : "no"}>
          {botWon ? "Generated with on-chain encrypted randomness" : winner}
        </span>
      </div>

      <div className="privacy-rows">
        <div className="privacy-cell">
          <span className="privacy-label">Group average</span>
          <strong className="privacy-state">
            <LockIcon width={15} height={15} />
            Encrypted
          </strong>
          <span className="privacy-sub">Stays encrypted on-chain</span>
        </div>
        <div className="privacy-cell">
          <span className="privacy-label">Target (2/3 of average)</span>
          <strong className="privacy-state">
            <LockIcon width={15} height={15} />
            Encrypted
          </strong>
          <span className="privacy-sub">Computed privately via FHE</span>
        </div>
      </div>

      <div className="verify-section" aria-labelledby="verify-heading">
        <h3 id="verify-heading" className="verify-heading">
          <ShieldCheckIcon width={16} height={16} />
          Who verified this winner?
        </h3>
        <ul className="verify-list">
          <li>
            <strong>Computed by Zama FHEVM (Sepolia):</strong> The contract ranks distances using encrypted math{" "}
            <code translate="no">Dᵢ = |3n·xᵢ − 2S|</code> without decrypting any player’s guess.
          </li>
          <li>
            <strong>Signed by Zama KMS:</strong> The Key Management Service returns a cryptographic proof checked
            on-chain by <code translate="no">FHE.checkSignatures(…)</code> before saving the winner. Nobody — not even
            the deployer — can alter the outcome.
          </li>
          <li>
            <strong>Permanent secrecy:</strong> Every individual guess, the sum, average, and 2/3 target stay encrypted
            forever.
          </li>
        </ul>
        {etherscanUrl && (
          <a className="verify-link" href={etherscanUrl} target="_blank" rel="noreferrer">
            <span>Inspect contract &amp; proof transactions on Sepolia Etherscan</span>
            <ExternalLinkIcon width={14} height={14} />
          </a>
        )}
      </div>

      <button className="btn-primary" type="button" onClick={onPlayNewRound} disabled={busy}>
        Play new round
      </button>
    </section>
  );
}
