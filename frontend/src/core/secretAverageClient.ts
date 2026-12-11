import { BrowserProvider, Contract, ContractFactory, JsonRpcProvider, ethers, type Eip1193Provider } from "ethers";
import { createInstance, initSDK, SepoliaConfig, type FhevmInstance } from "@zama-fhe/relayer-sdk/web";
import { decodeRoomCode } from "./roomCode";
import secretAverageArtifact from "./secretAverageArtifact.json";

export const SEPOLIA_CHAIN_ID = 11155111;
const SEPOLIA_CHAIN_ID_HEX = "0xaa36a7";
const STORAGE_KEY = "secret_average_contract_address_v3";
export const BOT_ADDRESS = "0x0000000000000000000000000000000000000b07";

export function isBotAddress(address: string): boolean {
  return address.toLowerCase() === BOT_ADDRESS;
}

const ENV_CONTRACT_ADDRESS = (import.meta.env.VITE_CONTRACT_ADDRESS ?? "").trim();
const DEFAULT_SEPOLIA_CONTRACT_ADDRESS = "0xFc8c310B0bf1d4018Ff3742B13c9A5AB4D09995F";
const SEPOLIA_RPC_URL = (
  import.meta.env.VITE_SEPOLIA_RPC_URL ?? "https://ethereum-sepolia-rpc.publicnode.com"
).trim();
const ENV_RELAYER_URL = (import.meta.env.VITE_RELAYER_URL ?? "").trim().replace(/\/+$/, "");

const SECRET_AVERAGE_ABI = [
  "function MIN_PLAYERS() view returns (uint8)",
  "function MAX_PLAYERS() view returns (uint8)",
  "function currentRoundId() view returns (uint256)",
  "function hasSubmitted(uint256 roundId, address player) view returns (bool)",
  "function nonces(address player) view returns (uint256)",
  "function startRound(uint256 deadline) returns (uint256 roundId)",
  "function startAndSubmitGuess(uint256 durationSeconds, bytes32 encryptedGuess, bytes inputProof) returns (uint256 roundId)",
  "function startAndSubmitGuessFor(address player, uint256 durationSeconds, bytes32 encryptedGuess, bytes inputProof, uint256 sigDeadline, bytes signature) returns (uint256 roundId)",
  "function submitGuess(uint256 roundId, bytes32 encryptedGuess, bytes inputProof)",
  "function submitGuessFor(uint256 roundId, address player, bytes32 encryptedGuess, bytes inputProof, uint256 sigDeadline, bytes signature)",
  "function closeRound(uint256 roundId)",
  "function closeWithBot(uint256 roundId)",
  "function revealResult(uint256 roundId, uint8 winnerIndex, uint32 totalSum, bytes decryptionProof)",
  "function getRoundStatus(uint256 roundId) view returns (uint8 phase, uint8 playerCount, uint256 deadline)",
  "function getPlayers(uint256 roundId) view returns (address[])",
  "function getResult(uint256 roundId) view returns (bool isRevealed, address winner, uint8 winnerIndex, uint32 average, uint32 totalSum)",
  "function getEncryptedResultHandles(uint256 roundId) view returns (bytes32 winnerIndexHandle, bytes32 sumHandle)",
  "event RoundOpened(uint256 indexed roundId, uint256 indexed deadline, address indexed opener)",
  "event GuessSubmitted(uint256 indexed roundId, address indexed player, uint8 indexed playerCount)",
  "event RoundClosed(uint256 indexed roundId, uint8 indexed playerCount)",
  "event ResultRevealed(uint256 indexed roundId, address indexed winner, uint8 indexed winnerIndex, uint32 average, uint32 totalSum)",
] as const;

export type RoundPhase = "none" | "open" | "closed" | "revealed";

export interface WalletState {
  hasMetaMask: boolean;
  address: string | null;
  chainId: number | null;
  isSepolia: boolean;
}

export interface RelayerStatus {
  available: boolean;
  relayerAddress: string | null;
  balanceEth: string | null;
}

export interface GameSnapshot {
  contractConfigured: boolean;
  roundId: number;
  latestRoundId: number;
  phase: RoundPhase;
  playerCount: number;
  maxPlayers: number;
  minPlayers: number;
  deadline: number;
  players: string[];
  userSubmitted: boolean;
  canStartNewRound: boolean;
  result: {
    isRevealed: boolean;
    winner: string;
    winnerIndex: number;
    average: number;
    totalSum: number;
  } | null;
}

declare global {
  interface Window {
    ethereum?: Eip1193Provider & {
      on?: (event: string, listener: (...args: unknown[]) => void) => void;
      removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
    };
  }
}

let fhevmInstancePromise: Promise<FhevmInstance> | null = null;
let readProviderInstance: JsonRpcProvider | null = null;

function getReadProvider(): JsonRpcProvider {
  if (!readProviderInstance) {
    readProviderInstance = new JsonRpcProvider(SEPOLIA_RPC_URL, SEPOLIA_CHAIN_ID, {
      staticNetwork: true,
    });
  }
  return readProviderInstance;
}

function getRelayerBaseUrl(): string {
  if (ENV_RELAYER_URL) {
    return ENV_RELAYER_URL;
  }
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host === "localhost" || host === "127.0.0.1") {
      return "http://localhost:8787";
    }
  }
  return "";
}

export async function getRelayerStatus(): Promise<RelayerStatus> {
  const baseUrl = getRelayerBaseUrl();
  if (!baseUrl) {
    return { available: false, relayerAddress: null, balanceEth: null };
  }
  try {
    const res = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(1500) });
    if (!res.ok) {
      return { available: false, relayerAddress: null, balanceEth: null };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      relayerAddress?: string;
      balanceEth?: string;
    };
    const hasBalance = Number(data.balanceEth ?? "0") > 0;
    if (data.ok && data.relayerAddress && ethers.isAddress(data.relayerAddress) && hasBalance) {
      return {
        available: true,
        relayerAddress: ethers.getAddress(data.relayerAddress),
        balanceEth: data.balanceEth ?? null,
      };
    }
    return { available: false, relayerAddress: null, balanceEth: data.balanceEth ?? null };
  } catch {
    return { available: false, relayerAddress: null, balanceEth: null };
  }
}

async function postToRelayer(path: string, payload: Record<string, unknown>): Promise<void> {
  const baseUrl = getRelayerBaseUrl();
  if (!baseUrl) {
    throw new Error("Gasless relayer URL is not configured.");
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as { ok?: boolean; error?: string };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || "Relayer request failed.");
  }
}

export function getContractAddress(): string {
  if (typeof window !== "undefined") {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get("room")?.trim() ?? "";
    if (roomParam) {
      try {
        const decoded = decodeRoomCode(roomParam);
        if (decoded.contractAddress && ethers.isAddress(decoded.contractAddress)) {
          return ethers.getAddress(decoded.contractAddress);
        }
      } catch {
        // Ignore malformed URL room param and fall back to stored/env address
      }
    }
    const param = params.get("contract")?.trim() ?? "";
    if (ethers.isAddress(param)) {
      return ethers.getAddress(param);
    }
    const stored = window.localStorage.getItem(STORAGE_KEY)?.trim() ?? "";
    if (ethers.isAddress(stored)) {
      return ethers.getAddress(stored);
    }
  }
  if (ethers.isAddress(ENV_CONTRACT_ADDRESS)) {
    return ethers.getAddress(ENV_CONTRACT_ADDRESS);
  }
  if (ethers.isAddress(DEFAULT_SEPOLIA_CONTRACT_ADDRESS)) {
    return ethers.getAddress(DEFAULT_SEPOLIA_CONTRACT_ADDRESS);
  }
  return "";
}

export function getInitialRoomFromUrl(): number | null {
  if (typeof window === "undefined") {
    return null;
  }
  const params = new URLSearchParams(window.location.search);
  const roomParam = params.get("room")?.trim() ?? "";
  if (roomParam) {
    try {
      return decodeRoomCode(roomParam).roundId;
    } catch {
      return null;
    }
  }
  const roundParam = Number(params.get("round") ?? "");
  return Number.isInteger(roundParam) && roundParam > 0 ? roundParam : null;
}

export async function setStoredContractAddress(address: string): Promise<string> {
  const trimmed = address.trim();
  if (!ethers.isAddress(trimmed)) {
    throw new Error("Please enter a valid contract address starting with 0x.");
  }
  const checksummed = ethers.getAddress(trimmed);
  const code = await getReadProvider().getCode(checksummed);
  if (code === "0x") {
    throw new Error(
      "That looks like a regular wallet address, not a deployed game contract. Click 'Deploy game contract to Sepolia' instead.",
    );
  }
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORAGE_KEY, checksummed);
  }
  return checksummed;
}

export function clearStoredContractAddress(): void {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(STORAGE_KEY);
  }
}

export function isContractConfigured(): boolean {
  return ethers.isAddress(getContractAddress());
}

export function hasMetaMask(): boolean {
  return typeof window !== "undefined" && Boolean(window.ethereum);
}

function getEthereumOrThrow(): NonNullable<Window["ethereum"]> {
  if (!window.ethereum) {
    throw new Error("MetaMask was not found. Please install the MetaMask browser extension and refresh this page.");
  }
  return window.ethereum;
}

async function getFhevmInstance(): Promise<FhevmInstance> {
  if (!fhevmInstancePromise) {
    fhevmInstancePromise = (async () => {
      await initSDK();
      return createInstance({
        ...SepoliaConfig,
        network: SEPOLIA_RPC_URL,
      });
    })().catch((err) => {
      fhevmInstancePromise = null;
      throw err;
    });
  }
  return fhevmInstancePromise;
}

export async function getWalletState(): Promise<WalletState> {
  if (!hasMetaMask()) {
    return { hasMetaMask: false, address: null, chainId: null, isSepolia: false };
  }
  const ethereum = getEthereumOrThrow();
  const provider = new BrowserProvider(ethereum);
  const accounts = (await ethereum.request({ method: "eth_accounts" })) as string[];
  const network = await provider.getNetwork();
  const chainId = Number(network.chainId);
  const address = accounts.length > 0 ? ethers.getAddress(accounts[0]) : null;

  return {
    hasMetaMask: true,
    address,
    chainId,
    isSepolia: chainId === SEPOLIA_CHAIN_ID,
  };
}

export async function connectWallet(): Promise<WalletState> {
  const ethereum = getEthereumOrThrow();
  await ethereum.request({ method: "eth_requestAccounts" });
  return getWalletState();
}

export async function switchToSepolia(): Promise<void> {
  const ethereum = getEthereumOrThrow();
  try {
    await ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: SEPOLIA_CHAIN_ID_HEX }],
    });
  } catch (err: unknown) {
    const code = (err as { code?: number })?.code;
    if (code === 4902) {
      await ethereum.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: SEPOLIA_CHAIN_ID_HEX,
            chainName: "Sepolia Testnet",
            nativeCurrency: { name: "Sepolia ETH", symbol: "ETH", decimals: 18 },
            rpcUrls: ["https://ethereum-sepolia-rpc.publicnode.com"],
            blockExplorerUrls: ["https://sepolia.etherscan.io"],
          },
        ],
      });
      return;
    }
    throw err;
  }
}

export function subscribeWalletEvents(onChange: () => void): () => void {
  const ethereum = window.ethereum;
  if (!ethereum?.on || !ethereum?.removeListener) {
    return () => {};
  }
  ethereum.on("accountsChanged", onChange);
  ethereum.on("chainChanged", onChange);
  return () => {
    ethereum.removeListener?.("accountsChanged", onChange);
    ethereum.removeListener?.("chainChanged", onChange);
  };
}

async function getReadContract(): Promise<Contract> {
  const address = getContractAddress();
  if (!ethers.isAddress(address)) {
    throw new Error("No contract address is set yet. Deploy the contract or paste an existing address.");
  }
  return new Contract(address, SECRET_AVERAGE_ABI, getReadProvider());
}

async function assertWalletHasSepoliaEth(signerAddress: string): Promise<void> {
  try {
    const balance = await getReadProvider().getBalance(signerAddress);
    if (balance === 0n) {
      throw new Error(
        "Your wallet has 0 Sepolia ETH for gas. Get free test ETH from https://cloud.google.com/application/web3/faucet/ethereum/sepolia and try again.",
      );
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes("0 Sepolia ETH")) {
      throw err;
    }
    // Ignore transient RPC balance check errors and let MetaMask proceed normally
  }
}

async function getWriteContract(): Promise<Contract> {
  const address = getContractAddress();
  if (!ethers.isAddress(address)) {
    throw new Error("No contract address is set yet. Deploy the contract or paste an existing address.");
  }
  const provider = new BrowserProvider(getEthereumOrThrow());
  const signer = await provider.getSigner();
  await assertWalletHasSepoliaEth(await signer.getAddress());
  return new Contract(address, SECRET_AVERAGE_ABI, signer);
}

export async function deployContractFromWallet(onStatus?: (message: string) => void): Promise<string> {
  const provider = new BrowserProvider(getEthereumOrThrow());
  const signer = await provider.getSigner();
  await assertWalletHasSepoliaEth(await signer.getAddress());

  onStatus?.("Please confirm contract deployment in MetaMask...");
  const factory = new ContractFactory(secretAverageArtifact.abi, secretAverageArtifact.bytecode, signer);
  const contract = await factory.deploy();

  onStatus?.("Waiting for Sepolia to confirm your new game contract...");
  await contract.waitForDeployment();

  const deployedAddress = await contract.getAddress();
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORAGE_KEY, ethers.getAddress(deployedAddress));
  }
  return deployedAddress;
}

export async function fetchGameState(
  userAddress: string | null,
  requestedRoundId?: number | null,
): Promise<GameSnapshot> {
  if (!isContractConfigured()) {
    return {
      contractConfigured: false,
      roundId: 0,
      latestRoundId: 0,
      phase: "none",
      playerCount: 0,
      maxPlayers: 8,
      minPlayers: 2,
      deadline: 0,
      players: [],
      userSubmitted: false,
      canStartNewRound: false,
      result: null,
    };
  }

  const address = getContractAddress();
  const code = await getReadProvider().getCode(address);
  if (code === "0x") {
    clearStoredContractAddress();
    throw new Error(
      "No SecretAverage contract was found at that saved address (it looks like a wallet address). Click 'Deploy game contract to Sepolia' below.",
    );
  }

  const contract = await getReadContract();
  const [currentRoundIdBig, minPlayersBig, maxPlayersBig] = await Promise.all([
    contract.currentRoundId() as Promise<bigint>,
    contract.MIN_PLAYERS() as Promise<bigint>,
    contract.MAX_PLAYERS() as Promise<bigint>,
  ]);

  const latestRoundId = Number(currentRoundIdBig);
  const minPlayers = Number(minPlayersBig);
  const maxPlayers = Number(maxPlayersBig);

  if (latestRoundId === 0) {
    return {
      contractConfigured: true,
      roundId: 0,
      latestRoundId: 0,
      phase: "none",
      playerCount: 0,
      maxPlayers,
      minPlayers,
      deadline: 0,
      players: [],
      userSubmitted: false,
      canStartNewRound: true,
      result: null,
    };
  }

  if (requestedRoundId && requestedRoundId > latestRoundId) {
    throw new Error(`Room #${requestedRoundId} does not exist on this contract yet.`);
  }

  const targetRoundId = requestedRoundId && requestedRoundId > 0 ? requestedRoundId : latestRoundId;
  const targetRoundBig = BigInt(targetRoundId);

  const [statusTuple, playersRaw, resultTuple, submitted] = await Promise.all([
    contract.getRoundStatus(targetRoundBig) as Promise<[bigint, bigint, bigint]>,
    contract.getPlayers(targetRoundBig) as Promise<string[]>,
    contract.getResult(targetRoundBig) as Promise<[boolean, string, bigint, bigint, bigint]>,
    userAddress ? (contract.hasSubmitted(targetRoundBig, userAddress) as Promise<boolean>) : Promise.resolve(false),
  ]);

  const phaseNum = Number(statusTuple[0]);
  const playerCount = Number(statusTuple[1]);
  const deadline = Number(statusTuple[2]);
  const phase: RoundPhase = phaseNum === 0 ? "open" : phaseNum === 1 ? "closed" : "revealed";

  const nowSeconds = Math.floor(Date.now() / 1000);
  const stalledRound = phase === "open" && nowSeconds >= deadline && playerCount < minPlayers;
  const canStartNewRound = phase === "revealed" || stalledRound;

  const isRevealed = Boolean(resultTuple[0]);

  return {
    contractConfigured: true,
    roundId: targetRoundId,
    latestRoundId,
    phase,
    playerCount,
    maxPlayers,
    minPlayers,
    deadline,
    players: [...playersRaw],
    userSubmitted: submitted,
    canStartNewRound,
    result: isRevealed
      ? {
          isRevealed: true,
          winner: resultTuple[1],
          winnerIndex: Number(resultTuple[2]),
          average: Number(resultTuple[3]),
          totalSum: Number(resultTuple[4]),
        }
      : null,
  };
}

export async function startNewRound(
  durationSeconds: number,
  onStatus?: (message: string) => void,
): Promise<void> {
  const contract = await getWriteContract();
  const deadline = Math.floor(Date.now() / 1000) + durationSeconds;

  onStatus?.("Please confirm starting a new round in MetaMask...");
  const tx = await contract.startRound(deadline);
  onStatus?.("Waiting for Sepolia confirmation...");
  await tx.wait();
}

export async function submitEncryptedGuess(
  roundId: number,
  guess: number,
  userAddress: string,
  onStatus?: (message: string) => void,
): Promise<void> {
  const clamped = Math.max(0, Math.min(100, Math.round(guess)));
  const contractAddress = getContractAddress();
  const relayer = await getRelayerStatus();

  onStatus?.("Loading Zama encryption tools in your browser...");
  const instance = await getFhevmInstance();

  if (relayer.available && relayer.relayerAddress) {
    onStatus?.("Encrypting your secret guess locally (0-gas mode)...");
    const input = instance.createEncryptedInput(contractAddress, relayer.relayerAddress);
    input.add32(clamped);
    const encrypted = await input.encrypt();
    const guessHandle = ethers.hexlify(encrypted.handles[0]);
    const inputProof = ethers.hexlify(encrypted.inputProof);

    const provider = new BrowserProvider(getEthereumOrThrow());
    const signer = await provider.getSigner();
    const readContract = await getReadContract();
    const nonce = (await readContract.nonces(userAddress)) as bigint;
    const sigDeadline = Math.floor(Date.now() / 1000) + 600;

    onStatus?.("Sign this free message in MetaMask (0 ETH fee)...");
    const signature = await signer.signTypedData(
      {
        name: "SecretAverage",
        version: "1",
        chainId: SEPOLIA_CHAIN_ID,
        verifyingContract: contractAddress,
      },
      {
        GuessPermit: [
          { name: "player", type: "address" },
          { name: "roundId", type: "uint256" },
          { name: "guessHandle", type: "bytes32" },
          { name: "nonce", type: "uint256" },
          { name: "deadline", type: "uint256" },
        ],
      },
      {
        player: userAddress,
        roundId,
        guessHandle,
        nonce,
        deadline: sigDeadline,
      },
    );

    onStatus?.("Submitting gaslessly through sponsor relayer...");
    await postToRelayer("/api/submit", {
      contractAddress,
      roundId,
      player: userAddress,
      encryptedGuess: guessHandle,
      inputProof,
      sigDeadline,
      signature,
    });
    return;
  }

  onStatus?.("Encrypting your secret guess locally...");
  const input = instance.createEncryptedInput(contractAddress, userAddress);
  input.add32(clamped);
  const encrypted = await input.encrypt();

  const contract = await getWriteContract();
  onStatus?.("Please approve the transaction in MetaMask...");
  const tx = await contract.submitGuess(
    roundId,
    ethers.hexlify(encrypted.handles[0]),
    ethers.hexlify(encrypted.inputProof),
  );

  onStatus?.("Sending encrypted guess to Sepolia...");
  await tx.wait();
}

export async function startAndSubmitEncryptedGuess(
  durationSeconds: number,
  guess: number,
  userAddress: string,
  onStatus?: (message: string) => void,
): Promise<void> {
  const clamped = Math.max(0, Math.min(100, Math.round(guess)));
  const contractAddress = getContractAddress();
  const relayer = await getRelayerStatus();

  onStatus?.("Loading Zama encryption tools in your browser...");
  const instance = await getFhevmInstance();

  if (relayer.available && relayer.relayerAddress) {
    onStatus?.("Encrypting your secret guess locally (0-gas mode)...");
    const input = instance.createEncryptedInput(contractAddress, relayer.relayerAddress);
    input.add32(clamped);
    const encrypted = await input.encrypt();
    const guessHandle = ethers.hexlify(encrypted.handles[0]);
    const inputProof = ethers.hexlify(encrypted.inputProof);

    const provider = new BrowserProvider(getEthereumOrThrow());
    const signer = await provider.getSigner();
    const readContract = await getReadContract();
    const nonce = (await readContract.nonces(userAddress)) as bigint;
    const sigDeadline = Math.floor(Date.now() / 1000) + 600;

    onStatus?.("Sign this free message in MetaMask (0 ETH fee)...");
    const signature = await signer.signTypedData(
      {
        name: "SecretAverage",
        version: "1",
        chainId: SEPOLIA_CHAIN_ID,
        verifyingContract: contractAddress,
      },
      {
        StartGuessPermit: [
          { name: "player", type: "address" },
          { name: "durationSeconds", type: "uint256" },
          { name: "guessHandle", type: "bytes32" },
          { name: "nonce", type: "uint256" },
          { name: "deadline", type: "uint256" },
        ],
      },
      {
        player: userAddress,
        durationSeconds,
        guessHandle,
        nonce,
        deadline: sigDeadline,
      },
    );

    onStatus?.("Starting round & submitting gaslessly...");
    await postToRelayer("/api/start-and-submit", {
      contractAddress,
      player: userAddress,
      durationSeconds,
      encryptedGuess: guessHandle,
      inputProof,
      sigDeadline,
      signature,
    });
    return;
  }

  onStatus?.("Encrypting your secret guess locally...");
  const input = instance.createEncryptedInput(contractAddress, userAddress);
  input.add32(clamped);
  const encrypted = await input.encrypt();

  const contract = await getWriteContract();
  onStatus?.("Please approve once in MetaMask to start and lock your guess...");
  const tx = await contract.startAndSubmitGuess(
    durationSeconds,
    ethers.hexlify(encrypted.handles[0]),
    ethers.hexlify(encrypted.inputProof),
  );

  onStatus?.("Starting round & locking your guess on Sepolia...");
  await tx.wait();
}

export async function closeActiveRound(roundId: number, onStatus?: (message: string) => void): Promise<void> {
  const relayer = await getRelayerStatus();
  if (relayer.available) {
    onStatus?.("Closing round gaslessly via sponsor relayer...");
    await postToRelayer("/api/close", { contractAddress: getContractAddress(), roundId });
    return;
  }

  const contract = await getWriteContract();
  onStatus?.("Please confirm closing the round in MetaMask...");
  const tx = await contract.closeRound(roundId);
  onStatus?.("Computing encrypted winner on Sepolia...");
  await tx.wait();
}

export async function finishRoundWithBot(roundId: number, onStatus?: (message: string) => void): Promise<void> {
  const relayer = await getRelayerStatus();
  if (relayer.available) {
    onStatus?.("Adding Encrypted Bot & computing winner gaslessly (0 ETH fee)...");
    await postToRelayer("/api/close-with-bot", { contractAddress: getContractAddress(), roundId });
    return;
  }

  const contract = await getWriteContract();
  onStatus?.("Please confirm adding Encrypted Bot & closing in MetaMask...");
  const tx = await contract.closeWithBot(roundId);
  onStatus?.("Generating bot's encrypted guess & computing winner on Sepolia...");
  await tx.wait();
}

export async function decryptAndRevealResult(roundId: number, onStatus?: (message: string) => void): Promise<void> {
  const contract = await getReadContract();

  onStatus?.("Reading encrypted winner handles from Sepolia...");
  const [winnerHandle, sumHandle] = (await contract.getEncryptedResultHandles(roundId)) as [string, string];

  onStatus?.("Loading Zama decryption tools...");
  const instance = await getFhevmInstance();

  onStatus?.("Requesting public decryption proof from Zama KMS...");
  const decrypted = await instance.publicDecrypt([winnerHandle, sumHandle]);

  const rawWinner =
    decrypted.clearValues[winnerHandle as `0x${string}`] ??
    decrypted.clearValues[winnerHandle.toLowerCase() as `0x${string}`];
  const rawSum =
    decrypted.clearValues[sumHandle as `0x${string}`] ??
    decrypted.clearValues[sumHandle.toLowerCase() as `0x${string}`];

  if (rawWinner === undefined || rawSum === undefined) {
    throw new Error("Could not read decrypted values from Zama KMS response. Please try again.");
  }

  const winnerIndex = Number(rawWinner);
  const totalSum = Number(rawSum);

  const relayer = await getRelayerStatus();
  if (relayer.available) {
    onStatus?.("Publishing winner & proof gaslessly via sponsor relayer...");
    await postToRelayer("/api/reveal", {
      contractAddress: getContractAddress(),
      roundId,
      winnerIndex,
      totalSum,
      decryptionProof: decrypted.decryptionProof,
    });
    return;
  }

  const writeContract = await getWriteContract();
  onStatus?.("Please confirm publishing the winner in MetaMask...");
  const tx = await writeContract.revealResult(roundId, winnerIndex, totalSum, decrypted.decryptionProof);
  onStatus?.("Verifying decryption proof on-chain...");
  await tx.wait();
}

export function subscribeContractEvents(_onUpdate: () => void): () => void {
  // Polling in App.tsx keeps state fresh via the read-only Sepolia RPC without eth_newFilter MetaMask noise.
  return () => {};
}

export function formatFriendlyError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes("user rejected") || lower.includes("action_rejected") || lower.includes("4001")) {
    return "Action cancelled in MetaMask.";
  }
  if (lower.includes("invalidsignature")) {
    return "Signature check failed. Please try signing again.";
  }
  if (lower.includes("signatureexpired")) {
    return "Signature expired before it was submitted. Please try again.";
  }
  if (lower.includes("alreadysubmitted")) {
    return "This wallet already submitted a guess for the current round.";
  }
  if (lower.includes("deadlinepassed")) {
    return "This round's timer already ended. You can close the round now.";
  }
  if (lower.includes("roundfull")) {
    return "This round already has all 8 players.";
  }
  if (lower.includes("toofewplayers")) {
    return "At least 2 players are required to close a round.";
  }
  if (lower.includes("botnotneeded")) {
    return "2 or more players have already joined — you can close the round directly.";
  }
  if (lower.includes("roundstillactive")) {
    return "The round is still open. Wait for the countdown to finish or for 8 players to join.";
  }
  if (lower.includes("previousroundactive")) {
    return "Please finish or reveal the current round before starting a new one.";
  }
  if (lower.includes("insufficient funds")) {
    return "Not enough Sepolia ETH to pay for gas.";
  }
  return raw.length > 180 ? `${raw.slice(0, 180)}...` : raw;
}
