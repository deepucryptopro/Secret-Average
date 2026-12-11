# Secret Average — Project & Agent Context

> **READ THIS FILE AT THE START OF EVERY SESSION.**
> The builder is non-technical and works across multiple sessions. Always explain things in plain, simple language and give exact commands to copy and paste.

## 1. Project Overview

- **Project Name:** Secret Average
- **Event:** Zama Developer Program Season 5 — Confidential Gaming
- **Deadline:** December 14, 2026
- **Base Template:** Official `fhevm-hardhat-template`
- **Official Docs Rule:** **ALWAYS** check `https://docs.zama.org/protocol` before using any FHE or Zama SDK function. **Never invent or guess APIs.**

## 2. What the Game Is

- **Players:** 2 to 8 players per round.
- **Gameplay:** Each player submits an encrypted guess from `0` to `100` (inclusive).
- **Winning Rule:** The player whose guess is closest to **2/3 of the average** of all submitted guesses wins.
- **On-Chain FHE Formula:** To avoid division inside FHE, the contract computes each player's scaled distance:
  $$D_i = |3n \cdot x_i - 2S|$$
  where:
  - $n$ = number of players ($2 \le n \le 8$)
  - $x_i$ = player $i$'s guess ($0 \le x_i \le 100$)
  - $S$ = sum of all players' guesses
  The smallest $D_i$ wins.
- **Tie-Breaker:** If two or more players have the exact same smallest distance $D_i$, the **earliest submitter** wins.

## 3. Round Plan

- **Round 1 (Software Only — Core Submission):**
  - Full playable browser game deployed on **Sepolia** testnet.
  - Must work completely with **NO hardware** connected.
- **Round 2 (Optional Hardware Add-On):**
  - Add an **ESP32** knob/button/display unit as an **optional** input and status display device.
  - **Hard Requirement:** The game must **always** remain 100% playable in the browser without the ESP32, because judges will not own the hardware.

## 4. ESP32 Security & Architecture Rules

- The ESP32 **NEVER** holds private keys.
- The ESP32 **NEVER** encrypts anything.
- The ESP32 **NEVER** talks to the blockchain or RPC nodes.
- The ESP32 **ONLY** sends a guess number (`0–100`) and button presses (`confirm`) to the browser over USB serial, and displays game status/results received from the browser.
- The **browser** validates every incoming serial message, handles all FHE encryption via the Zama SDK, and signs/sends all blockchain transactions via the user's wallet.
- See [docs/DEVICE_PROTOCOL.md](docs/DEVICE_PROTOCOL.md) for the exact serial protocol.

## 5. Folder Map & Freeze Rules

| Folder | Purpose | Round 1 Status | Round 2 Rule |
| :--- | :--- | :--- | :--- |
| `contracts/` | Solidity FHEVM game contract & tests | Active | **FROZEN** after Round 1 is approved |
| `frontend/src/core/` | Contract calls, Zama SDK, encryption | Active | **FROZEN** after Round 1 is approved |
| `frontend/src/inputs/` | `InputSource` interface + `ManualInputSource` (slider) | Active | Add `SerialInputSource` here |
| `frontend/src/device/` | `DeviceBridge` (status messages to hardware) | Stub only | Fill in Web Serial logic here |
| `frontend/src/ui/` | Screens and UI components | Active | Edit/add UI for optional device |
| `firmware/` | ESP32 code | Empty | Add ESP32 firmware here |
| `docs/` | Project documentation & protocols | Active | Edit/add docs as needed |

## 6. Agent Working Rules

1. **Read First:** Read `AGENT_CONTEXT.md` at the start of every session before doing anything else.
2. **Announce Files First:** Before making any edit or creating any file, tell the user which exact files you will touch and why.
3. **Verify Zama APIs:** Always check `https://docs.zama.org/protocol` before using any FHEVM Solidity type/function or Zama frontend/relayer SDK function. Never guess APIs from memory.
4. **Respect Frozen Folders:** In Round 2, **only** add new files or edit files inside `frontend/src/inputs/`, `frontend/src/device/`, `firmware/`, and `frontend/src/ui/`. **NEVER** edit `contracts/` or `frontend/src/core/` (the **FROZEN** folders) without the user's explicit approval.
5. **Keep Changes Small:** Make small, focused, verifiable steps rather than huge sweeping changes.
6. **Commit Reminder:** After every working step, tell the user to run:
   ```bash
   git add -A && git commit -m "<message>"
   ```
   *(If the user is on Windows PowerShell 5.1, remind them they can run the two commands one after another or separated by `;` instead of `&&`.)*
7. **Simple Language:** Explain everything in plain, beginner-friendly language and always provide exact commands to run.
8. **Update Status Only on Confirmation:** Only check off items in the Status section below after the user confirms that step is complete.

## 7. Status

- [ ] Contract done
- [ ] Tests passing
- [ ] Frontend done
- [ ] Sepolia deployed
- [ ] Full round verified on Sepolia
- [ ] Round 2 started
