import { useState } from "react";
import type { WalletState } from "../core/secretAverageClient";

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
      <section className="card main-card">
        <h1>Connect your wallet</h1>
        <p className="lead">
          Secret Average runs on the Ethereum Sepolia test network. Install MetaMask to play in your browser.
        </p>
        <div className="notice error">
          MetaMask was not detected in this browser. Install the MetaMask extension, then reload this page.
        </div>
        <a
          className="btn-primary"
          href="https://metamask.io/download/"
          target="_blank"
          rel="noreferrer"
        >
          Get MetaMask
        </a>
      </section>
    );
  }

  if (!wallet.address) {
    return (
      <section className="card main-card">
        <h1>Connect your wallet</h1>
        <p className="lead">
          Connect MetaMask on the Sepolia test network to submit your encrypted guess.
        </p>
        <button className="btn-primary" type="button" onClick={onConnect} disabled={busy}>
          {busy ? "Connecting..." : "Connect wallet"}
        </button>
      </section>
    );
  }

  if (!wallet.isSepolia) {
    return (
      <section className="card main-card">
        <h1>Wrong network</h1>
        <p className="lead">
          Your wallet is connected to chain ID {wallet.chainId ?? "unknown"}. Please switch MetaMask to Sepolia
          (chain ID 11155111).
        </p>
        <div className="notice error">
          Wrong network detected. Secret Average only works on the Sepolia testnet.
        </div>
        <button className="btn-primary" type="button" onClick={onSwitchToSepolia} disabled={busy}>
          {busy ? "Switching..." : "Switch to Sepolia"}
        </button>
      </section>
    );
  }

  if (!contractConfigured) {
    return (
      <section className="card main-card">
        <h1>Launch your game contract</h1>
        <p className="lead">
          Your Sepolia wallet is connected. Click below to deploy a new Secret Average game, or paste a friend&apos;s
          room code / contract address to join theirs.
        </p>

        <button className="btn-primary" type="button" onClick={onDeployContract} disabled={busy}>
          {busy ? "Deploying to Sepolia..." : "Deploy game contract to Sepolia"}
        </button>

        <div className="divider">or join with a room code / contract address</div>

        <div className="input-row">
          <input
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder="Paste SA-... room code or 0x... contract"
            disabled={busy}
            className="text-input"
            aria-label="Room code or contract address"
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
      </section>
    );
  }

  return null;
}
