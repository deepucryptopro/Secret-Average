import { ethers } from "ethers";

const PREFIX = "SA";

export interface DecodedRoom {
  roundId: number;
  contractAddress: string | null;
}

/**
 * Encodes a Sepolia contract address and round ID into a compact shareable room code:
 * Format: SA-<roundId>-<base36Address>
 */
export function encodeRoomCode(contractAddress: string, roundId: number): string {
  if (!ethers.isAddress(contractAddress) || !Number.isInteger(roundId) || roundId <= 0) {
    return "";
  }
  const checksummed = ethers.getAddress(contractAddress);
  const compactAddr = BigInt(checksummed).toString(36).toUpperCase();
  return `${PREFIX}-${roundId}-${compactAddr}`;
}

/**
 * Parses a Room Code (e.g. "SA-3-...", "SA-3", or full invite URL "...?room=SA-3-...").
 * Throws a friendly error if the format is invalid.
 */
export function decodeRoomCode(rawInput: string): DecodedRoom {
  let text = rawInput.trim();
  if (!text) {
    throw new Error("Please paste a room code or invite link.");
  }

  // Allow pasting a full invite URL directly into the box.
  if (text.includes("room=")) {
    try {
      const url = new URL(text.startsWith("http") ? text : `https://dummy.local/${text.replace(/^\/+/, "")}`);
      const roomParam = url.searchParams.get("room")?.trim();
      if (roomParam) {
        text = roomParam;
      }
    } catch {
      const match = text.match(/room=([^&\s]+)/i);
      if (match?.[1]) {
        text = decodeURIComponent(match[1]);
      }
    }
  }

  const parts = text.toUpperCase().split("-").filter(Boolean);

  // Short numeric code like "3" or "SA-3" when contract is already known
  if (parts.length === 1 && /^\d+$/.test(parts[0])) {
    const roundId = Number(parts[0]);
    if (roundId > 0) {
      return { roundId, contractAddress: null };
    }
  }
  if (parts.length === 2 && parts[0] === PREFIX && /^\d+$/.test(parts[1])) {
    const roundId = Number(parts[1]);
    if (roundId > 0) {
      return { roundId, contractAddress: null };
    }
  }

  // Full portable code: SA-<roundId>-<base36Address>
  if (parts.length === 3 && parts[0] === PREFIX && /^\d+$/.test(parts[1])) {
    const roundId = Number(parts[1]);
    if (roundId <= 0) {
      throw new Error("Invalid room number in room code.");
    }
    const addrNum = parseBase36BigInt(parts[2]);
    const hex = `0x${addrNum.toString(16).padStart(40, "0")}`;
    if (hex.length !== 42 || !ethers.isAddress(hex)) {
      throw new Error("Invalid contract part in room code.");
    }
    return { roundId, contractAddress: ethers.getAddress(hex) };
  }

  throw new Error("Invalid room code. Example format: SA-1-... or paste the full invite link.");
}

export function buildInviteLink(contractAddress: string, roundId: number): string {
  const code = encodeRoomCode(contractAddress, roundId);
  if (!code || typeof window === "undefined") {
    return "";
  }
  const url = new URL(window.location.href);
  url.search = "";
  url.searchParams.set("room", code);
  return url.toString();
}

function parseBase36BigInt(value: string): bigint {
  if (!/^[0-9A-Z]+$/.test(value)) {
    throw new Error("Invalid characters in room code.");
  }
  let result = 0n;
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    const digit = code >= 48 && code <= 57 ? BigInt(code - 48) : BigInt(code - 55);
    result = result * 36n + digit;
  }
  return result;
}
