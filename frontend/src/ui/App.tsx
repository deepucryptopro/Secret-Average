import { useCallback, useEffect, useMemo, useState } from "react";
import { ethers } from "ethers";
import { AlertCircle, ArrowUpRight, Loader2 } from "lucide-react";
import { decodeRoomCode } from "../core/roomCode";
import {
  clearStoredContractAddress,
  closeActiveRound,
  connectWallet,
  decryptAndRevealResult,
  deployContractFromWallet,
  fetchGameState,
  finishRoundWithBot,
  formatFriendlyError,
  getContractAddress,
  getInitialRoomFromUrl,
  getRelayerStatus,
  getWalletState,
  setStoredContractAddress,
  startAndSubmitEncryptedGuess,
  submitEncryptedGuess,
  subscribeContractEvents,
  subscribeWalletEvents,
  switchToSepolia,
  type GameSnapshot,
  type WalletState,
} from "../core/secretAverageClient";
import { ManualInputSource } from "../inputs/ManualInputSource";
import { ConnectCard } from "./ConnectCard";
import { shortAddress } from "./format";
import { InfoModal, type InfoModalTab } from "./InfoModal";
import { PlayCard } from "./PlayCard";
import { ResultCard } from "./ResultCard";
import { StepBar, type UiStep } from "./StepBar";
import { WaitingCard } from "./WaitingCard";

const INITIAL_WALLET: WalletState = {
  hasMetaMask: true,
  address: null,
  chainId: null,
  isSepolia: false,
};

function BrandLogo() {
  return (
    <svg className="brand-mark-svg" viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="24" height="24" rx="7" fill="#17140A" stroke="rgba(245,200,66,0.45)" strokeWidth="1.2" />
      <path
        d="M17.5 10.2c-.8-1.1-2-1.7-3.5-1.7-2.2 0-3.7 1.2-3.7 2.8 0 1.7 1.5 2.4 3.8 2.9 2.4.5 3.9 1.2 3.9 3 0 1.7-1.6 3-4 3-1.8 0-3.3-.7-4.1-1.9"
        stroke="#F5C842"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="19.5" cy="8.5" r="1.6" fill="#FFDA66" />
    </svg>
  );
}

export function App() {
  const inputSource = useMemo(() => new ManualInputSource(50), []);
  const [guess, setGuess] = useState<number>(() => inputSource.getGuess());
  const [durationMinutes, setDurationMinutes] = useState<number>(5);
  const [readyForNewRound, setReadyForNewRound] = useState<boolean>(false);
  const [joinedRoomId, setJoinedRoomId] = useState<number | null>(() => getInitialRoomFromUrl());
  const [watchedRoundId, setWatchedRoundId] = useState<number | null>(null);
  const [infoTab, setInfoTab] = useState<InfoModalTab | null>(null);

  const [wallet, setWallet] = useState<WalletState>(INITIAL_WALLET);
  const [game, setGame] = useState<GameSnapshot | null>(null);
  const [nowSeconds, setNowSeconds] = useState<number>(() => Math.floor(Date.now() / 1000));

  const [busy, setBusy] = useState<boolean>(false);
  const [txStatus, setTxStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const activeContractAddress = getContractAddress();

  const [gasless, setGasless] = useState<boolean>(false);

  useEffect(() => {
    const unsubscribe = inputSource.onChange((nextGuess) => setGuess(nextGuess));
    return () => {
      unsubscribe();
      inputSource.destroy();
    };
  }, [inputSource]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowSeconds(Math.floor(Date.now() / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const [nextWallet, relayer] = await Promise.all([getWalletState(), getRelayerStatus()]);
      setWallet(nextWallet);
      setGasless(relayer.available);

      if (nextWallet.address && nextWallet.isSepolia) {
        const snapshot = await fetchGameState(nextWallet.address, joinedRoomId);
        setGame(snapshot);
        if (snapshot.phase === "open" || snapshot.phase === "closed") {
          setReadyForNewRound(false);
        }
      } else {
        setGame(null);
      }
    } catch (err) {
      setGame(null);
      setError(formatFriendlyError(err));
    }
  }, [joinedRoomId]);

  useEffect(() => {
    void refreshAll();
    const unsubWallet = subscribeWalletEvents(() => {
      setError(null);
      void refreshAll();
    });
    const unsubContract = subscribeContractEvents(() => {
      void refreshAll();
    });
    const poll = window.setInterval(() => {
      void refreshAll();
    }, 8000);

    return () => {
      unsubWallet();
      unsubContract();
      window.clearInterval(poll);
    };
  }, [refreshAll]);

  const secondsLeft = game && game.deadline > 0 ? Math.max(0, game.deadline - nowSeconds) : 0;

  useEffect(() => {
    if (game && (game.phase === "open" || game.phase === "closed") && game.roundId > 0) {
      setWatchedRoundId(game.roundId);
    }
  }, [game]);

  const currentStep: UiStep = useMemo(() => {
    if (!wallet.hasMetaMask || !wallet.address || !wallet.isSepolia || !game || !game.contractConfigured) {
      return "connect";
    }
    if (readyForNewRound && game.canStartNewRound) {
      return "play";
    }
    if (game.phase === "revealed" && game.result?.isRevealed) {
      const userWasInRound = game.players.some(
        (p) => p.toLowerCase() === wallet.address!.toLowerCase(),
      );
      const explicitlyJoined = joinedRoomId === game.roundId || watchedRoundId === game.roundId;
      if (userWasInRound || explicitlyJoined) {
        return "result";
      }
      return "play";
    }
    if (game.phase === "closed") {
      return "waiting";
    }
    if (game.phase === "open") {
      if (game.userSubmitted || secondsLeft === 0 || game.playerCount >= game.maxPlayers) {
        return "waiting";
      }
      return "play";
    }
    return "play";
  }, [wallet, game, secondsLeft, readyForNewRound, joinedRoomId, watchedRoundId]);

  const hasOpenRound = Boolean(
    game && game.phase === "open" && !game.canStartNewRound && !readyForNewRound,
  );

  async function runAction(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      await refreshAll();
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      const lower = raw.toLowerCase();
      if (lower.includes("0x29e3b953") || lower.includes("roundnotclosed")) {
        await refreshAll();
        setError(null);
      } else {
        setError(formatFriendlyError(err));
      }
    } finally {
      setBusy(false);
      setTxStatus(null);
    }
  }

  const submitPlayGuess = useCallback(() => {
    if (busy || currentStep !== "play" || !game || !wallet.address) {
      return;
    }
    const addr = wallet.address;
    if (hasOpenRound) {
      void runAction(async () => {
        await submitEncryptedGuess(game.roundId, inputSource.getGuess(), addr, setTxStatus);
      });
    } else {
      void runAction(async () => {
        setJoinedRoomId(null);
        clearUrlRoomParam();
        await startAndSubmitEncryptedGuess(
          durationMinutes * 60,
          inputSource.getGuess(),
          addr,
          setTxStatus,
        );
        setReadyForNewRound(false);
      });
    }
  }, [busy, currentStep, game, wallet.address, hasOpenRound, inputSource, durationMinutes]);

  function clearUrlRoomParam() {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (url.searchParams.has("room") || url.searchParams.has("round")) {
      url.searchParams.delete("room");
      url.searchParams.delete("round");
      window.history.replaceState({}, "", url.toString());
    }
  }

  async function handleJoinInput(rawInput: string) {
    const trimmed = rawInput.trim();
    if (ethers.isAddress(trimmed)) {
      setTxStatus("Checking contract address on Sepolia…");
      await setStoredContractAddress(trimmed);
      setJoinedRoomId(null);
      clearUrlRoomParam();
      return;
    }

    const decoded = decodeRoomCode(trimmed);
    setTxStatus(`Joining Room #${decoded.roundId}…`);
    if (decoded.contractAddress) {
      await setStoredContractAddress(decoded.contractAddress);
    }
    setJoinedRoomId(decoded.roundId);
    setReadyForNewRound(false);
  }

  const etherscanUrl = activeContractAddress
    ? `https://sepolia.etherscan.io/address/${activeContractAddress}`
    : null;

  return (
    <div className="app-shell">
      <a className="skip-link" href="#game-stage">
        Skip to game
      </a>

      <header className="top-header">
        <div className="header-inner">
          <a className="brand" href="#game-stage">
            <BrandLogo />
            <span className="brand-name" translate="no">
              Secret Average
            </span>
          </a>

          <nav className="header-nav" aria-label="Primary">
            <a className="nav-link is-active" href="#game-stage">
              Game
            </a>
            <button type="button" className="nav-link" onClick={() => setInfoTab("how")}>
              How it works
            </button>
            <button type="button" className="nav-link" onClick={() => setInfoTab("privacy")}>
              Privacy
            </button>
            <a className="nav-link" href="https://docs.zama.org/protocol" target="_blank" rel="noreferrer">
              <span>Docs</span>
              <ArrowUpRight size={13} strokeWidth={1.8} aria-hidden="true" />
            </a>
          </nav>

          <div className="header-right">
            <span className={`net-pill ${wallet.address && !wallet.isSepolia ? "is-wrong" : ""}`}>
              <span className={`status-dot ${wallet.address && !wallet.isSepolia ? "is-error" : ""}`} aria-hidden="true" />
              <span className="net-text">
                {wallet.address && !wallet.isSepolia ? "Wrong Network" : "Sepolia Testnet"}
              </span>
            </span>
            {wallet.address && (
              <span className="wallet-pill" translate="no">
                {shortAddress(wallet.address)}
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="main-content">
        {txStatus && (
          <div className="status-banner" role="status" aria-live="polite">
            <Loader2 size={16} strokeWidth={2} className="spin-icon" aria-hidden="true" />
            <span>{txStatus}</span>
          </div>
        )}

        {error && (
          <div className="notice is-error" role="alert">
            <AlertCircle size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {currentStep === "connect" ? (
          <ConnectCard
            wallet={wallet}
            contractConfigured={Boolean(activeContractAddress) && (game ? game.contractConfigured : true)}
            busy={busy}
            onConnect={() =>
              void runAction(async () => {
                setTxStatus("Opening MetaMask…");
                await connectWallet();
              })
            }
            onSwitchToSepolia={() =>
              void runAction(async () => {
                setTxStatus("Switching MetaMask to Sepolia…");
                await switchToSepolia();
              })
            }
            onDeployContract={() =>
              void runAction(async () => {
                setJoinedRoomId(null);
                clearUrlRoomParam();
                await deployContractFromWallet(setTxStatus);
              })
            }
            onJoinOrLoad={(value) =>
              void runAction(async () => {
                await handleJoinInput(value);
              })
            }
            onOpenHowItWorks={() => setInfoTab("how")}
          />
        ) : (
          <div className="game-layout">
            <StepBar currentStep={currentStep} />

            <div id="game-stage" key={currentStep} style={{ minWidth: 0 }}>
              {currentStep === "play" && game && (
                <PlayCard
                  roundId={hasOpenRound ? game.roundId : game.latestRoundId}
                  hasOpenRound={hasOpenRound}
                  gasless={gasless}
                  playerCount={game.playerCount}
                  maxPlayers={game.maxPlayers}
                  secondsLeft={secondsLeft}
                  guess={guess}
                  durationMinutes={durationMinutes}
                  busy={busy}
                  onGuessChange={(val) => inputSource.setGuess(val)}
                  onDurationChange={setDurationMinutes}
                  onStartAndSubmit={submitPlayGuess}
                  onSubmitGuess={submitPlayGuess}
                  onJoinRoomCode={(code) =>
                    void runAction(async () => {
                      await handleJoinInput(code);
                    })
                  }
                />
              )}

              {currentStep === "waiting" && game && (
                <WaitingCard
                  contractAddress={activeContractAddress}
                  roundId={game.roundId}
                  phase={game.phase}
                  players={game.players}
                  maxPlayers={game.maxPlayers}
                  minPlayers={game.minPlayers}
                  secondsLeft={secondsLeft}
                  userAddress={wallet.address}
                  userSubmitted={game.userSubmitted}
                  busy={busy}
                  onCloseRound={() =>
                    void runAction(async () => {
                      await closeActiveRound(game.roundId, setTxStatus);
                    })
                  }
                  onFinishWithBot={() =>
                    void runAction(async () => {
                      await finishRoundWithBot(game.roundId, setTxStatus);
                    })
                  }
                  onRevealResult={() =>
                    void runAction(async () => {
                      await decryptAndRevealResult(game.roundId, setTxStatus);
                    })
                  }
                  onPlayNewRound={() => {
                    setJoinedRoomId(null);
                    setWatchedRoundId(null);
                    clearUrlRoomParam();
                    setReadyForNewRound(true);
                  }}
                />
              )}

              {currentStep === "result" && game && game.result && (
                <ResultCard
                  roundId={game.roundId}
                  winner={game.result.winner}
                  players={game.players}
                  userAddress={wallet.address}
                  contractAddress={activeContractAddress}
                  busy={busy}
                  onPlayNewRound={() => {
                    setJoinedRoomId(null);
                    setWatchedRoundId(null);
                    clearUrlRoomParam();
                    setReadyForNewRound(true);
                  }}
                />
              )}
            </div>
          </div>
        )}
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <div className="footer-left">
            <span>Zama FHEVM · Sepolia Testnet</span>
            {activeContractAddress && (
              <>
                <span aria-hidden="true">·</span>
                <code className="mono-chip" translate="no">
                  {shortAddress(activeContractAddress)}
                </code>
                <button
                  type="button"
                  className="btn-link is-muted"
                  onClick={() => {
                    clearStoredContractAddress();
                    setJoinedRoomId(null);
                    clearUrlRoomParam();
                    setError(null);
                    void refreshAll();
                  }}
                >
                  Change
                </button>
              </>
            )}
          </div>
          {etherscanUrl && (
            <a className="nav-link" href={etherscanUrl} target="_blank" rel="noreferrer">
              <span>Contract on Etherscan</span>
              <ArrowUpRight size={13} strokeWidth={1.8} aria-hidden="true" />
            </a>
          )}
        </div>
      </footer>

      <InfoModal
        openTab={infoTab}
        contractAddress={activeContractAddress}
        onChangeTab={setInfoTab}
        onClose={() => setInfoTab(null)}
      />
    </div>
  );
}
