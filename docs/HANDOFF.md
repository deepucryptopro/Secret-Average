# Secret Average — Project Handoff Summary

**Last updated:** 2026-12-09  
**Project root:** `C:\Users\deepu\.gemini\antigravity\scratch\secret-average`  
**Event & Deadline:** Zama Developer Program Season 5 (Confidential Gaming) — Deadline **December 14, 2026**  
**Builder Note:** Non-technical builder on **Windows 11 / PowerShell 5.1**. PowerShell execution policy blocks `npm.ps1`, so always use `npm.cmd` instead of `npm`, and run PowerShell commands on separate lines (no `&&`).

---

## 1. Current Status (Round 1 Complete, Round 2 Ready to Start)

### What Already Works
1. **Smart Contract (`contracts/SecretAverage.sol`):**
   - Uses `@fhevm/solidity` `^0.11.1` (`ZamaEthereumConfig`, `FHE.*`), Solidity `0.8.27` (`cancun`).
   - Supports 2–8 players, encrypted `externalEuint32` guesses clamped to `0–100` via `FHE.select`.
   - Computes winner confidentially using $D_i = |3n \cdot x_i - 2S|$ with strict `<` so ties go to the earliest submitter.
   - Public decryption uses `FHE.makePubliclyDecryptable` on `encryptedWinnerIndex` only, verified on-chain with `FHE.checkSignatures`. Individual guesses, the group sum, the average, and the 2/3 target stay encrypted on-chain forever.
   - Functions:
     - `startRound(uint256 deadline)`
     - `startAndSubmitGuess(uint256 durationSeconds, externalEuint32 encryptedGuess, bytes calldata inputProof)` (1-tx open + guess)
     - `startAndSubmitGuessFor(...)` and `submitGuessFor(...)` (gasless EIP-712 signature forwarding with `nonces`)
     - `submitGuess(uint256 roundId, externalEuint32 encryptedGuess, bytes calldata inputProof)`
     - `closeRound(uint256 roundId)` (after deadline or when 8 players join)
     - `closeWithBot(uint256 roundId)` (on-chain encrypted random bot using `FHE.randEuint8(128)` clamped to `0–100` + close in 1 tx when 1 player joined)
     - `revealResult(uint256 roundId, uint8 winnerIndex, bytes calldata decryptionProof)`
     - View functions: `getRoundStatus`, `getPlayerCount`, `getDeadline`, `getPlayers`, `getResult`, `getEncryptedResultHandle`, `domainSeparator`, `hasSubmitted`, `nonces`, `currentRoundId`
     - Events: `RoundOpened`, `GuessSubmitted`, `RoundClosed`, `ResultRevealed`

2. **Contract Tests & Linters:**
   - `test/SecretAverage.ts`: **12 passing** tests (normal round, tie-breaker, duplicate rejection, `>100` clamping, `<2` players + stalled round restart, 8-player early close, tampered proof rejection, 1-tx `startAndSubmitGuess`, `closeWithBot`, `closeWithBot` guards, gasless EIP-712 `startAndSubmitGuessFor`/`submitGuessFor`, forged signature rejection).
   - `npm.cmd run lint:sol` (`solhint --max-warnings 0`), `npm.cmd run lint:ts` (`eslint .`), and `npm.cmd run build:ts` all pass.

3. **Optional Gasless Sponsor Relayer (`relayer/server.ts`):**
   - Run with `npm.cmd run relayer` (port `8787`, reads `PRIVATE_KEY` and `SEPOLIA_RPC_URL` from root `.env`).
   - Serializes transactions so wallet nonces never clash.
   - Exposes `GET /api/health` and `POST /api/start-and-submit`, `/api/submit`, `/api/close`, `/api/close-with-bot`, `/api/reveal`.

4. **Frontend (`frontend/`):**
   - React 18 + Vite 6 + TypeScript + `ethers` `^6.16.0` + `@zama-fhe/relayer-sdk/web` `^0.4.1`.
   - `frontend/vite.config.ts` excludes `@zama-fhe/relayer-sdk` from `optimizeDeps` so `tfhe_bg.wasm` and `kms_lib_bg.wasm` resolve cleanly.
   - `frontend/src/core/secretAverageClient.ts`: All MetaMask, Sepolia (`11155111`), Zama SDK encryption/decryption, in-browser `ContractFactory` deploy (`secretAverageArtifact.json`), `localStorage` address storage (`secret_average_contract_address_v4`), automatic gasless relayer detection + direct MetaMask fallback.
   - `frontend/src/core/roomCode.ts`: Portable room codes (`SA-<roundId>-<base36Address>`) and invite URLs (`?room=...`).
   - `frontend/src/inputs/InputSource.ts` & `ManualInputSource.ts`: Swappable `InputSource` interface (`getGuess()`, `onChange()`).
   - `frontend/src/device/DeviceStatus.ts`: Round 1 no-op stub ready for Round 2 Web Serial output.
   - `frontend/src/ui/`: Dark theme (`#0b0f17` / `#131a26` / `#f5b700`), 4-step bar (`1 Connect`, `2 Play`, `3 Waiting`, `4 Result`), `ConnectCard`, `PlayCard`, `WaitingCard` (with Room Code / Invite Link copy box and `Finish with Encrypted Bot`), `ResultCard`, `HowItWorks`.
   - `cd frontend` + `npm.cmd run build` passes cleanly (188 modules + bundled WASM).
   - **Live Sepolia test:** The builder already deployed the contract via MetaMask on Sepolia and verified a full round through Reveal in Chrome.

---

## 2. Exact Files in the Repo

- Docs & Config: `AGENT_CONTEXT.md`, `README.md`, `docs/DEVICE_PROTOCOL.md`, `docs/HANDOFF.md`, `.gitignore`, `.env.example`, `package.json`, `tsconfig.json`, `hardhat.config.ts`, `eslint.config.mjs`, `.solhint.json`
- Smart Contract & Scripts: `contracts/SecretAverage.sol`, `test/SecretAverage.ts`, `deploy/deploy.ts`, `scripts/deploy-sepolia.ts`, `tasks/accounts.ts`, `relayer/server.ts`
- Frontend:
  - `frontend/package.json`, `frontend/tsconfig.json`, `frontend/vite.config.ts`, `frontend/index.html`, `frontend/.env.example`
  - `frontend/src/main.tsx`, `frontend/src/styles.css`, `frontend/src/vite-env.d.ts`
  - `frontend/src/core/secretAverageClient.ts`, `frontend/src/core/secretAverageArtifact.json`, `frontend/src/core/roomCode.ts`
  - `frontend/src/inputs/InputSource.ts`, `frontend/src/inputs/ManualInputSource.ts`
  - `frontend/src/device/DeviceStatus.ts`
  - `frontend/src/ui/App.tsx`, `ConnectCard.tsx`, `PlayCard.tsx`, `WaitingCard.tsx`, `ResultCard.tsx`, `StepBar.tsx`, `HowItWorks.tsx`, `format.ts`

---

## 3. Pending Setup & What Needs to Be Done Next

### A. Initialize Git & Branch (Not Done Yet)
- `.git` does not exist yet and `git config user.name` / `user.email` are not set.
- Run:
  ```powershell
  cd C:\Users\deepu\.gemini\antigravity\scratch\secret-average
  git init -b main
  git config user.name "Your Name"
  git config user.email "you@example.com"
  git add -A
  git commit -m "Round 1 complete on Sepolia"
  git checkout -b esp32-round2
  ```
- Also update `AGENT_CONTEXT.md` status checkboxes (once confirmed) and freeze `contracts/` and `frontend/src/core/`.

### B. Round 2 — Optional ESP32 Hardware Add-On
**Strict Rules:**
- **NEVER** edit `contracts/` or `frontend/src/core/` in Round 2.
- Only edit/add inside `frontend/src/inputs/`, `frontend/src/device/`, `frontend/src/ui/`, and `firmware/`.
- ESP32 **never** holds private keys, **never** encrypts, **never** talks to blockchain.
- Game **must always remain 100% playable without ESP32**.
- Follow `docs/DEVICE_PROTOCOL.md` (`115200` baud, 1 JSON line per message):
  1. Create `frontend/src/inputs/SerialInputSource.ts` implementing `InputSource` (Web Serial API, ignores values outside `0–100` or invalid JSON, emits guess updates + confirm callback).
  2. Fill in `frontend/src/device/DeviceStatus.ts` to send `state` and `result` JSON lines over the open Web Serial writer when connected.
  3. Update `frontend/src/ui/` to add an optional **"Connect ESP32"** button (hidden/graceful on unsupported browsers, never blocks `ManualInputSource`).
  4. Create `firmware/` ESP32 sketch (potentiometer/encoder `0–100` + confirm button + optional display).

### C. Final Submission Prep (Before Dec 14, 2026)
1. Save the deployed Sepolia `0x...` address in `frontend/.env` (`VITE_CONTRACT_ADDRESS=0x...`).
2. Deploy `frontend/` to static hosting (e.g., Vercel or Netlify) with `VITE_CONTRACT_ADDRESS` set.
3. Verify a live round on the hosted URL, check off `AGENT_CONTEXT.md` boxes, and submit!
