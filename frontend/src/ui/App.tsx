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
      // Brand-new visitor who was not in the finished round starts straight at Play!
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
      // 0x29e3b953 = RoundNotClosed() — happens if reveal is clicked again after the round already revealed.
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
      setTxStatus("Checking contract address on Sepolia...");
      await setStoredContractAddress(trimmed);
      setJoinedRoomId(null);
      clearUrlRoomParam();
      return;
    }

    const decoded = decodeRoomCode(trimmed);
    setTxStatus(`Joining Room #${decoded.roundId}...`);
    if (decoded.contractAddress) {
      await setStoredContractAddress(decoded.contractAddress);
    }
    setJoinedRoomId(decoded.roundId);
    setReadyForNewRound(false);
  }

  return (
    <div className="app-shell">
      <header className="top-header">
        <div className="brand">
          <span className="brand-dot" aria-hidden="true" />
          <span className="brand-title">Secret Average</span>
        </div>
        {wallet.address && (
          <div className="wallet-badge">
            {gasless && <span className="net-ok">0-Fee ·</span>}
            <span className={wallet.isSepolia ? "net-ok" : "net-bad"}>
              {wallet.isSepolia ? "Sepolia" : "Wrong Network"}
            </span>
            <span>{shortAddress(wallet.address)}</span>
          </div>
        )}
      </header>

      <StepBar currentStep={currentStep} />

      <main className="content">
        {txStatus && (
          <div className="status-banner" role="status" aria-live="polite">
            <span className="spinner" aria-hidden="true" />
            <span>{txStatus}</span>
          </div>
        )}

        {error && (
          <div className="notice error" role="alert">
            {error}
          </div>
        )}

        {currentStep === "connect" && (
          <ConnectCard
            wallet={wallet}
            contractConfigured={Boolean(activeContractAddress) && (game ? game.contractConfigured : true)}
            busy={busy}
            onConnect={() =>
              void runAction(async () => {
                setTxStatus("Opening MetaMask...");
                await connectWallet();
              })
            }
            onSwitchToSepolia={() =>
              void runAction(async () => {
                setTxStatus("Switching MetaMask to Sepolia...");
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

        <HowItWorks />
        {activeContractAddress && (
          <p className="hint">
            Contract on Sepolia: <code>{activeContractAddress}</code>{" "}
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
          </p>
        )}
      </main>
    </div>
  );
}
