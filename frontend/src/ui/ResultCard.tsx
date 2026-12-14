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

  return (
    <section className="card main-card">
      <div className="meta-row">
        <span className="pill">Round #{roundId}</span>
        <span className="pill">{players.length} players</span>
        <span className="pill">Zama KMS verified</span>
      </div>

      <h1>{youWon ? `You won Round #${roundId}` : `Round #${roundId} result`}</h1>

      <div className="winner-highlight">
        <span className="winner-label">
          Winner {youWon ? "(You!)" : botWon ? "(On-Chain Bot)" : ""}
        </span>
        <strong className="winner-address">{botWon ? "Encrypted Bot 🤖" : shortAddress(winner)}</strong>
        <span className="winner-full">{botWon ? "On-chain encrypted random player" : winner}</span>
      </div>

      <div className="stats-grid">
        <div className="stat-box">
          <span className="stat-label">Group Average</span>
          <strong className="stat-value stat-encrypted">Encrypted 🔒</strong>
          <span className="stat-sub">Stays encrypted on-chain</span>
        </div>
        <div className="stat-box">
          <span className="stat-label">Target (2/3 of Average)</span>
          <strong className="stat-value stat-encrypted">Encrypted 🔒</strong>
          <span className="stat-sub">Computed privately on-chain</span>
        </div>
      </div>

      <div className="verify-box" aria-label="Verification source">
        <h2 className="verify-title">Who verified this winner?</h2>
        <ul className="verify-list">
          <li>
            <strong>Computed by Zama FHEVM (Sepolia):</strong> The smart contract picks the closest player using
            encrypted math (<code>Dᵢ = |3n·xᵢ − 2S|</code>) without reading anyone&apos;s guess.
          </li>
          <li>
            <strong>Verified by Zama KMS:</strong> Zama&apos;s Key Management Service signs a cryptographic decryption
            proof, and the contract checks it on-chain via <code>FHE.checkSignatures(...)</code> before saving the
            winner. Nobody — not even the app owner — can fake or edit this result.
          </li>
          <li>
            <strong>Individual guesses:</strong> Stay encrypted on Sepolia and are never decrypted.
          </li>
        </ul>
        {etherscanUrl && (
          <a className="verify-link" href={etherscanUrl} target="_blank" rel="noreferrer">
            Verify smart contract &amp; proof transactions on Sepolia Etherscan ↗
          </a>
        )}
        <p className="verify-note">
          Full on-chain privacy: Every individual guess, the group sum, the average, and the 2/3 target stay
          permanently encrypted on Sepolia. Only the verified winner is decrypted and stored on-chain.
        </p>
      </div>

      <button className="btn-primary" type="button" onClick={onPlayNewRound} disabled={busy}>
        Play new round
      </button>
    </section>
  );
}
