import "dotenv/config";
import http, { type IncomingMessage, type ServerResponse } from "node:http";
import { ethers } from "ethers";

const PORT = Number(process.env.RELAYER_PORT || 8787);
const RPC_URL = (process.env.SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com").trim();
const RAW_KEY = (process.env.PRIVATE_KEY || "").trim();
const ALLOWED_CONTRACT = (process.env.ALLOWED_CONTRACT_ADDRESS || "").trim().toLowerCase();

if (!RAW_KEY) {
  console.error("Missing PRIVATE_KEY in .env file.");
  console.error("Copy .env.example to .env and add a Sepolia test wallet private key to run the gasless relayer.");
  process.exit(1);
}

const PRIVATE_KEY = RAW_KEY.startsWith("0x") ? RAW_KEY : `0x${RAW_KEY}`;
const provider = new ethers.JsonRpcProvider(RPC_URL);
const wallet = new ethers.Wallet(PRIVATE_KEY, provider);

const SECRET_AVERAGE_ABI = [
  "function startAndSubmitGuessFor(address player, uint256 durationSeconds, bytes32 encryptedGuess, bytes inputProof, uint256 sigDeadline, bytes signature) returns (uint256)",
  "function submitGuessFor(uint256 roundId, address player, bytes32 encryptedGuess, bytes inputProof, uint256 sigDeadline, bytes signature)",
  "function closeRound(uint256 roundId)",
  "function closeWithBot(uint256 roundId)",
  "function revealResult(uint256 roundId, uint8 winnerIndex, uint32 totalSum, bytes decryptionProof)",
] as const;

// Serialize relayer transactions so concurrent requests never clash on wallet nonce.
let txQueue: Promise<unknown> = Promise.resolve();

function enqueueTx<T>(fn: () => Promise<T>): Promise<T> {
  const next = txQueue.then(fn, fn);
  txQueue = next.catch(() => undefined);
  return next;
}

function sendJson(res: ServerResponse, status: number, body: Record<string, unknown>): void {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(JSON.stringify(body));
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

function getValidatedContract(contractAddress: unknown): ethers.Contract {
  if (typeof contractAddress !== "string" || !ethers.isAddress(contractAddress)) {
    throw new Error("Invalid contractAddress");
  }
  if (ALLOWED_CONTRACT && contractAddress.toLowerCase() !== ALLOWED_CONTRACT) {
    throw new Error("Contract address is not allowlisted on this relayer");
  }
  return new ethers.Contract(ethers.getAddress(contractAddress), SECRET_AVERAGE_ABI, wallet);
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    sendJson(res, 204, {});
    return;
  }

  try {
    if (req.method === "GET" && req.url === "/api/health") {
      const balanceWei = await provider.getBalance(wallet.address);
      sendJson(res, 200, {
        ok: true,
        relayerAddress: wallet.address,
        chainId: 11155111,
        balanceEth: ethers.formatEther(balanceWei),
      });
      return;
    }

    if (req.method !== "POST") {
      sendJson(res, 404, { error: "Not found" });
      return;
    }

    const body = await readJsonBody(req);
    const contract = getValidatedContract(body.contractAddress);

    const receiptHash = await enqueueTx(async () => {
      if (req.url === "/api/start-and-submit") {
        const tx = await contract.startAndSubmitGuessFor(
          body.player,
          body.durationSeconds,
          body.encryptedGuess,
          body.inputProof,
          body.sigDeadline,
          body.signature,
        );
        const receipt = await tx.wait();
        return receipt.hash as string;
      }

      if (req.url === "/api/submit") {
        const tx = await contract.submitGuessFor(
          body.roundId,
          body.player,
          body.encryptedGuess,
          body.inputProof,
          body.sigDeadline,
          body.signature,
        );
        const receipt = await tx.wait();
        return receipt.hash as string;
      }

      if (req.url === "/api/close") {
        const tx = await contract.closeRound(body.roundId);
        const receipt = await tx.wait();
        return receipt.hash as string;
      }

      if (req.url === "/api/close-with-bot") {
        const tx = await contract.closeWithBot(body.roundId);
        const receipt = await tx.wait();
        return receipt.hash as string;
      }

      if (req.url === "/api/reveal") {
        const tx = await contract.revealResult(
          body.roundId,
          body.winnerIndex,
          body.totalSum,
          body.decryptionProof,
        );
        const receipt = await tx.wait();
        return receipt.hash as string;
      }

      throw new Error("Unknown relayer endpoint");
    });

    sendJson(res, 200, { ok: true, txHash: receiptHash });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    sendJson(res, 400, { ok: false, error: message });
  }
});

server.listen(PORT, () => {
  console.log(`Secret Average gasless relayer listening on http://localhost:${PORT}`);
  console.log(`Sponsor wallet: ${wallet.address}`);
});
