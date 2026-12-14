import { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Code2,
  LockKeyhole,
  Play,
  ShieldCheck,
  Target,
  Trophy,
  Wallet,
} from "lucide-react";
import type { WalletState } from "../core/secretAverageClient";
import { FheHeroVisual } from "./FheHeroVisual";

interface ConnectCardProps {
  wallet: WalletState;
  contractConfigured: boolean;
  busy: boolean;
  onConnect: () => void;
  onSwitchToSepolia: () => void;
  onDeployContract: () => void;
  onJoinOrLoad: (addressOrRoomCode: string) => void;
  onOpenHowItWorks: () => void;
}

export function ConnectCard({
  wallet,
  contractConfigured,
  busy,
  onConnect,
  onSwitchToSepolia,
  onDeployContract,
  onJoinOrLoad,
  onOpenHowItWorks,
}: ConnectCardProps) {
  const [manualInput, setManualInput] = useState("");

  const needsSetupBox =
    !wallet.hasMetaMask ||
    Boolean(wallet.address && !wallet.isSepolia) ||
    Boolean(wallet.address && wallet.isSepolia && !contractConfigured);

  return (
    <div id="game-stage">
      <section className="home-hero">
        <div className="home-left">
          <p className="eyebrow">A privacy game on Zama FHEVM</p>
          <h1 className="home-headline">
            Your number.
            <span className="home-headline-accent">Your secret.</span>
          </h1>
          <p className="home-lead">
            Get closest to two-thirds of the group average — without revealing your guess.
          </p>

          {!needsSetupBox && (
            <div className="home-actions">
              <button className="btn-primary" type="button" onClick={onConnect} disabled={busy}>
                <Wallet size={17} strokeWidth={2} aria-hidden="true" />
                <span>{busy ? "Connecting…" : "Connect wallet"}</span>
                {!busy && <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />}
              </button>
              <button className="btn-secondary" type="button" onClick={onOpenHowItWorks}>
                <Play size={14} strokeWidth={2} aria-hidden="true" />
                <span>How it works</span>
              </button>
            </div>
          )}

          {!wallet.hasMetaMask && (
            <div className="connect-panel-box">
              <div className="notice is-error" role="alert">
                <AlertCircle size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>MetaMask was not detected in this browser. Install it to connect on Sepolia.</span>
              </div>
              <a className="btn-primary" href="https://metamask.io/download/" target="_blank" rel="noreferrer">
                <span>Get MetaMask</span>
                <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
              </a>
            </div>
          )}

          {wallet.hasMetaMask && wallet.address && !wallet.isSepolia && (
            <div className="connect-panel-box">
              <div className="notice is-error" role="alert">
                <AlertCircle size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>
                  Wrong network (chain <span className="mono-text">{wallet.chainId ?? "unknown"}</span>). Switch
                  MetaMask to Sepolia (<span className="mono-text">11155111</span>) to play.
                </span>
              </div>
              <button className="btn-primary" type="button" onClick={onSwitchToSepolia} disabled={busy}>
                <Wallet size={16} strokeWidth={2} aria-hidden="true" />
                <span>{busy ? "Switching…" : "Switch to Sepolia"}</span>
              </button>
            </div>
          )}

          {wallet.hasMetaMask && wallet.address && wallet.isSepolia && !contractConfigured && (
            <div className="connect-panel-box">
              <button className="btn-primary" type="button" onClick={onDeployContract} disabled={busy}>
                <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />
                <span>{busy ? "Deploying to Sepolia…" : "Deploy game contract to Sepolia"}</span>
              </button>
              <div className="join-divider">or join an existing round</div>
              <div className="input-row">
                <input
                  id="connect-room-input"
                  name="roomOrContract"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder="Paste room code (e.g. SA-4-…)"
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
            </div>
          )}

          <div className="home-trust" aria-label="Technology details">
            <span className="trust-item">
              <ShieldCheck size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>Built on Zama FHEVM</span>
            </span>
            <span className="trust-item">
              <LockKeyhole size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>Sepolia Testnet</span>
            </span>
            <span className="trust-item">
              <Code2 size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>Open Source</span>
            </span>
          </div>
        </div>

        <FheHeroVisual />
      </section>

      <section className="home-strip" aria-label="How the game works in 3 steps">
        <div className="strip-step">
          <span className="strip-icon" aria-hidden="true">
            <Target size={19} strokeWidth={1.85} />
          </span>
          <span className="strip-copy">
            <strong>Choose a number</strong>
            <span>Pick a value from 0 – 100.</span>
          </span>
        </div>

        <span className="strip-arrow" aria-hidden="true">
          <ArrowRight size={16} strokeWidth={1.75} />
        </span>

        <div className="strip-step">
          <span className="strip-icon" aria-hidden="true">
            <LockKeyhole size={19} strokeWidth={1.85} />
          </span>
          <span className="strip-copy">
            <strong>Encrypt your guess</strong>
            <span>Your number stays private using FHE.</span>
          </span>
        </div>

        <span className="strip-arrow" aria-hidden="true">
          <ArrowRight size={16} strokeWidth={1.75} />
        </span>

        <div className="strip-step">
          <span className="strip-icon" aria-hidden="true">
            <Trophy size={19} strokeWidth={1.85} />
          </span>
          <span className="strip-copy">
            <strong>Discover the winner</strong>
            <span>The closest to 2/3 of the average wins.</span>
          </span>
        </div>
      </section>
    </div>
  );
}
