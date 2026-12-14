import { useCallback, useEffect, useMemo, useState } from "react";
import { ethers } from "ethers";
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
import { HowItWorks } from "./HowItWorks";
import { AlertIcon, BoltIcon, BrandMark, ExternalLinkIcon } from "./Icons";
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

export function App() {
  const inputSource = useMemo(() => new ManualInputSource(50), []);
  const [guess, setGuess] = useState<number>(() => inputSource.getGuess());
  const [durationMinutes, setDurationMinutes] = useState<number>(5);
  const [readyForNewRound, setReadyForNewRound] = useState<boolean>(false);
  const [joinedRoomId, setJoinedRoomId] = useState<number | null>(() => getInitialRoomFromUrl());
  const [watchedRoundId, setWatchedRoundId] = useState<number | null>(null);

  const [wallet, setWallet] = useState<WalletState>(INITIAL_WALLET);
  const [game, setGame] = useState<GameSnapshot | null>(null);
  const [nowSeconds, setNowSeconds] = useState<number>(() => Math.floor(Date.now() / 1000));

  const [busy, setBusy] = useState<boolean>(false);
  const [txStatus, setTxStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gasless, setGasless] = useState<boolean>(false);
  const activeContractAddress = getContractAddress();

  // Sync React guess state with ManualInputSource (slider and number input).
  useEffect(() => {
    const unsubscribe = inputSource.onChange((nextGuess) => setGuess(nextGuess));
    return () => {
      unsubscribe();
      inputSource.destroy();
    };
  }, [inputSource]);

  // Live 1-second timer for the round countdown.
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

  // Load initial wallet/game state and subscribe to MetaMask + contract events.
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

  // Remember the active round in this session so if someone clicks Reveal, we show its Result.
  useEffect(() => {
    if (game && (game.phase === "open" || game.phase === "closed") && game.roundId > 0) {
      setWatchedRoundId(game.roundId);
    }
  }, [game]);

  // Decide which of the 4 steps to display.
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
          <div className="brand">
            <BrandMark className="brand-mark" />
            <span className="brand-title" translate="no">
              Secret Average
            </span>
          </div>

          <div className="header-meta">
            {!wallet.address ? (
              <span className="header-net-label">
                <span className="status-dot" aria-hidden="true" />
                Sepolia testnet
              </span>
            ) : (
              <div className="wallet-badge">
                {gasless && (
                  <span className="gasless-tag">
                    <BoltIcon width={13} height={13} />
                    0-fee
                  </span>
                )}
                <span className={`net-tag ${wallet.isSepolia ? "" : "is-bad"}`}>
                  <span className={`status-dot ${wallet.isSepolia ? "" : "is-bad"}`} aria-hidden="true" />
                  <span className="net-tag-text">{wallet.isSepolia ? "Sepolia" : "Wrong network"}</span>
                </span>
                <span className="wallet-addr" translate="no">
                  {shortAddress(wallet.address)}
                </span>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="workspace">
        <div className="intro-rail">
          <div className="intro-copy">
            <h1 className="intro-headline">Closest to two&#8209;thirds wins.</h1>
            <p className="intro-lead">
              A confidential multiplayer guessing game on Sepolia. Every guess, sum, and average stays encrypted
              on-chain — only the verified winner is revealed.
            </p>
            <div className="intro-formula">
              <code translate="no">Dᵢ = |3n·xᵢ − 2S|</code>
              <span className="formula-note">Encrypted ranking</span>
            </div>
          </div>

          <StepBar currentStep={currentStep} />
        </div>

        <div id="game-stage" className="stage-column" key={currentStep}>
          {txStatus && (
            <div className="status-banner" role="status" aria-live="polite">
              <span className="spinner" aria-hidden="true" />
              <span>{txStatus}</span>
            </div>
          )}

          {error && (
            <div className="notice error" role="alert">
              <AlertIcon />
              <span>{error}</span>
            </div>
          )}

          {currentStep === "connect" && (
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
            />
          )}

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

        <HowItWorks />
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <div className="footer-contract">
            <span>Built on Zama FHEVM</span>
            {activeContractAddress && (
              <>
                <span aria-hidden="true">/</span>
                <code translate="no">{shortAddress(activeContractAddress)}</code>
                <button
                  type="button"
                  className="link-btn"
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
          <div className="footer-links">
            {etherscanUrl && (
              <a className="footer-link" href={etherscanUrl} target="_blank" rel="noreferrer">
                <span>Sepolia Etherscan</span>
                <ExternalLinkIcon width={13} height={13} />
              </a>
            )}
            <a className="footer-link" href="https://docs.zama.org/protocol" target="_blank" rel="noreferrer">
              <span>Zama Docs</span>
              <ExternalLinkIcon width={13} height={13} />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
