import { useState } from "react";
import type { WalletState } from "../core/secretAverageClient";
import { AlertIcon, ArrowRightIcon, ExternalLinkIcon } from "./Icons";

interface ConnectCardProps {
  wallet: WalletState;
  contractConfigured: boolean;
  busy: boolean;
  onConnect: () => void;
  onSwitchToSepolia: () => void;
  onDeployContract: () => void;
  onJoinOrLoad: (addressOrRoomCode: string) => void;
}

export function ConnectCard({
  wallet,
  contractConfigured,
  busy,
  onConnect,
  onSwitchToSepolia,
  onDeployContract,
  onJoinOrLoad,
}: ConnectCardProps) {
  const [manualInput, setManualInput] = useState("");

  if (!wallet.hasMetaMask) {
    return (
      <section className="game-stage">
        <div className="stage-header">
          <h2 className="stage-title">Connect your wallet</h2>
          <p className="stage-lead">
            Secret Average runs on Ethereum Sepolia. Install the MetaMask extension to encrypt and submit your guess.
          </p>
        </div>
        <div className="notice error" role="alert">
          <AlertIcon />
          <span>MetaMask was not detected in this browser. Install it, then reload this page.</span>
        </div>
        <a
          className="btn-primary"
          href="https://metamask.io/download/"
          target="_blank"
          rel="noreferrer"
          style={{ marginTop: 18 }}
        >
          <span>Get MetaMask</span>
          <ExternalLinkIcon width={16} height={16} />
        </a>
        <div className="connect-facts">
          <div className="connect-fact">
            <span className="connect-fact-val">2–8</span>
            <span className="connect-fact-lbl">Players</span>
          </div>
          <div className="connect-fact">
            <span className="connect-fact-val">0–100</span>
            <span className="connect-fact-lbl">Encrypted range</span>
          </div>
          <div className="connect-fact">
            <span className="connect-fact-val">Sepolia</span>
            <span className="connect-fact-lbl">Zama FHEVM</span>
          </div>
        </div>
      </section>
    );
  }

  if (!wallet.address) {
    return (
      <section className="game-stage">
        <div className="stage-header">
          <h2 className="stage-title">Connect your wallet</h2>
          <p className="stage-lead">
            Connect MetaMask on the Sepolia test network to join a confidential round or start one solo against the
            encrypted bot.
          </p>
        </div>
        <button className="btn-primary" type="button" onClick={onConnect} disabled={busy}>
          <span>{busy ? "Connecting…" : "Connect wallet"}</span>
          {!busy && <ArrowRightIcon width={16} height={16} />}
        </button>
        <div className="connect-facts">
          <div className="connect-fact">
            <span className="connect-fact-val">2–8</span>
            <span className="connect-fact-lbl">Players</span>
          </div>
          <div className="connect-fact">
            <span className="connect-fact-val">0–100</span>
            <span className="connect-fact-lbl">Encrypted range</span>
          </div>
          <div className="connect-fact">
            <span className="connect-fact-val">Sepolia</span>
            <span className="connect-fact-lbl">Zama FHEVM</span>
          </div>
        </div>
      </section>
    );
  }

  if (!wallet.isSepolia) {
    return (
      <section className="game-stage">
        <div className="stage-header">
          <h2 className="stage-title">Switch to Sepolia</h2>
          <p className="stage-lead">
            Your wallet is connected to chain ID <span translate="no">{wallet.chainId ?? "unknown"}</span>. Switch
            MetaMask to Sepolia (chain ID <span translate="no">11155111</span>) to continue.
          </p>
        </div>
        <div className="notice error" role="alert" style={{ marginBottom: 18 }}>
          <AlertIcon />
          <span>Wrong network detected. Secret Average only runs on the Sepolia testnet.</span>
        </div>
        <button className="btn-primary" type="button" onClick={onSwitchToSepolia} disabled={busy}>
          <span>{busy ? "Switching…" : "Switch to Sepolia"}</span>
          {!busy && <ArrowRightIcon width={16} height={16} />}
        </button>
      </section>
    );
  }

  if (!contractConfigured) {
    return (
      <section className="game-stage">
        <div className="stage-header">
          <h2 className="stage-title">Launch game contract</h2>
          <p className="stage-lead">
            Your Sepolia wallet is connected. Deploy a new Secret Average contract below, or paste a room code to join
            an existing round.
          </p>
        </div>

        <button className="btn-primary" type="button" onClick={onDeployContract} disabled={busy}>
          <span>{busy ? "Deploying to Sepolia…" : "Deploy game contract to Sepolia"}</span>
          {!busy && <ArrowRightIcon width={16} height={16} />}
        </button>

        <div className="secondary-section">
          <label htmlFor="connect-room-input" className="field-label">
            Or join with a room code or contract address
          </label>
          <div className="input-row">
            <input
              id="connect-room-input"
              name="roomOrContract"
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="SA-… room code or 0x… contract"
              disabled={busy}
              className="text-input"
            />
            <button
              type="button"
              className="btn-secondary"
              onClick={() => onJoinOrLoad(manualInput)}
              disabled={busy || !manualInput.trim()}
            >
              Join
            </button>
          </div>
        </div>
      </section>
    );
  }

  return null;
}
