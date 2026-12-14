# Secret Average — Confidential Guessing Game

A confidential multiplayer game built on Zama's **FHEVM** protocol for the **Zama Developer Program Season 5 (Confidential Gaming)**.

- **Players:** 2 to 8 players per round
- **Secret Guesses:** Each player submits an encrypted number from `0` to `100`
- **Winning Rule:** Closest guess to **2/3 of the average** wins (ties go to the earliest submitter)
- **Privacy:** Individual guesses stay encrypted on-chain; only the winner and group average are revealed
- **Live Sepolia Contract:** [`0xFc8c310B0bf1d4018Ff3742B13c9A5AB4D09995F`](https://sepolia.etherscan.io/address/0xFc8c310B0bf1d4018Ff3742B13c9A5AB4D09995F)

---

## Project Structure

- `contracts/` — `SecretAverage.sol` FHEVM smart contract
- `test/` — Hardhat unit tests for the smart contract
- `relayer/` — Optional gasless sponsor relayer server (`0 ETH` fees for players)
- `scripts/` & `deploy/` — Sepolia deployment scripts
- `frontend/` — React + Vite + TypeScript browser app (MetaMask + Zama Relayer SDK)
- `docs/` — Optional hardware protocol (`DEVICE_PROTOCOL.md`)

---

## How to Run Locally (Step by Step)

> **Windows PowerShell tip:** If Windows blocks `npm`, use `npm.cmd` instead of `npm` in every command below.

### 1. Run Smart Contract Tests (No Wallet or ETH Needed)

From the project root folder:

```powershell
npm.cmd install
npm.cmd run test
```

### 2. Deploy the Contract to Sepolia Testnet

1. Copy `.env.example` to `.env` in the project root.
2. Open `.env` and paste a **test-only** wallet private key into `PRIVATE_KEY=` (make sure it has a small amount of free Sepolia ETH).
3. Run:

```powershell
npm.cmd run deploy:sepolia:script
```

4. Copy the printed contract address (it starts with `0x...`).

### 3. Start the Frontend App

1. Open the `frontend` folder and copy `frontend/.env.example` to `frontend/.env`.
2. Open `frontend/.env` and paste your contract address:

```env
VITE_CONTRACT_ADDRESS=0xYourDeployedContractAddressHere
```

3. Install frontend packages and start the local web server:

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

4. Open the local URL shown in the terminal (usually `http://localhost:5173`) in a browser with MetaMask installed.

---

## What to Check in the Browser

1. **Connect:** Click **Connect wallet**. If MetaMask is on Ethereum Mainnet or another chain, click **Switch to Sepolia**.
2. **Start & Play:** Start a new round (2, 5, or 10 minutes), pick a number from `0` to `100`, and click **Lock in my secret guess**. Confirm the MetaMask popup.
3. **Waiting:** Verify you see `"Your guess is encrypted and locked."` and your address in the player list with `Hidden 🔒`. Have a second MetaMask account submit a guess in the same round.
4. **Close & Reveal:** Once the timer hits `00:00` (or 8 players join), click **Close round**, then click **Reveal winner** to verify the winner via Zama KMS while keeping all guesses, the group sum, and the average encrypted on-chain.
