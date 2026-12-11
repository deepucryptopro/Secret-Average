import { isBotAddress } from "../core/secretAverageClient";
import { shortAddress } from "./format";

interface ResultCardProps {
  roundId: number;
  winner: string;
  average: number;
  totalSum: number;
  players: string[];
  userAddress: string | null;
  busy: boolean;
  onPlayNewRound: () => void;
}

export function ResultCard({
  roundId,
  winner,
  average,
  totalSum,
  players,
  userAddress,
  busy,
  onPlayNewRound,
}: ResultCardProps) {
  const count = Math.max(1, players.length);
  const exactAverage = totalSum / count;
  const targetTwoThirds = (2 * exactAverage) / 3;
  const youWon = Boolean(userAddress && winner.toLowerCase() === userAddress.toLowerCase());
  const botWon = isBotAddress(winner);

  return (
    <section className="card main-card">
      <div className="meta-row">
        <span className="pill">Round #{roundId}</span>
        <span className="pill">{players.length} players</span>
        <span className="pill">Result verified</span>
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
          <strong className="stat-value">
            {Number.isInteger(exactAverage) ? average : exactAverage.toFixed(1)}
          </strong>
        </div>
        <div className="stat-box">
          <span className="stat-label">Target (2/3 of Average)</span>
          <strong className="stat-value">{targetTwoThirds.toFixed(1)}</strong>
        </div>
      </div>

      <p className="hint">All individual guesses remain encrypted and private on Sepolia.</p>

      <button className="btn-primary" type="button" onClick={onPlayNewRound} disabled={busy}>
        Play new round
      </button>
    </section>
  );
}
