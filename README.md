# Secret Average — Confidential Guessing Game

A confidential multiplayer game built on Zama's **FHEVM** protocol for the **Zama Developer Program Season 5 (Confidential Gaming)**.

- **Live App:** [https://www.mathsfunzama.website/](https://www.mathsfunzama.website/)
- **Live Sepolia Contract:** [`0x02Dc8392f0B7834F80bA2b0C4d938f3E31e62221`](https://sepolia.etherscan.io/address/0x02Dc8392f0B7834F80bA2b0C4d938f3E31e62221)
- **Players:** 2 to 8 players per round (or play solo against the on-chain Encrypted Bot)
- **Secret Guesses:** Each player submits an encrypted integer from `0` to `100`
- **Winning Rule:** Closest guess to **2/3 of the group average** wins (ties go to the earliest submitter)
- **On-Chain Math:** Scores are ranked confidentially with `Dᵢ = |3n·xᵢ − 2S|` without dividing encrypted values
- **Full Privacy:** Individual guesses, the group sum, the average, and the 2/3 target remain **permanently encrypted on-chain** — only the Zama KMS–verified winner (`winnerIndex`) is decrypted and published via `FHE.checkSignatures(...)`

---

## Play Live

1. Open [https://www.mathsfunzama.website/](https://www.mathsfunzama.website/) in a browser with **MetaMask** installed.
2. **Connect:** Click **Connect wallet**. If MetaMask is on another network, click **Switch to Sepolia** (free Sepolia test ETH required).
3. **Make your move:** Pick a round timer (`2`, `5`, or `10 min`), choose a secret number from `0` to `100`, and click **Encrypt & lock guess**. *(You can also paste a friend's room code or invite link to join an open round.)*
4. **Waiting room:** You will see **Your move is locked.** with each player marked **Encrypted**. Share the room code / invite link for more players, or click **Finish with Encrypted Bot** to test solo right away.
5. **Close & Reveal:** Once the timer hits `00:00` (or 8 players join), click **Close round**, then click **Reveal verified winner** to fetch the Zama KMS decryption proof and verify the winner on-chain.

---

## Project Structure

- `contracts/` — `SecretAverage.sol` FHEVM smart contract (winner-only reveal)
- `test/` — Hardhat unit tests for the smart contract
- `relayer/` — Optional gasless sponsor relayer server (`0 ETH` fees for players)
- `scripts/` & `deploy/` — Sepolia deployment scripts
- `frontend/` — React + Vite + TypeScript browser app (MetaMask + Zama Relayer SDK)
- `docs/` — Project documentation and handoff notes

---

## Optional: Run & Verify Locally (For Developers)

> **Windows PowerShell tip:** If Windows blocks `npm`, use `npm.cmd` instead of `npm` in every command below.

### 1. Run Smart Contract Tests (No Wallet or ETH Needed)

From the project root folder:

```powershell
npm.cmd install
npm.cmd run test
```

### 2. Deploy Your Own Copy to Sepolia Testnet (Optional)

Players using [https://www.mathsfunzama.website/](https://www.mathsfunzama.website/) do **not** need to deploy anything — everyone plays on the live contract above. If you want to deploy a separate instance:

1. Copy `.env.example` to `.env` in the project root.
2. Open `.env` and paste a **test-only** wallet private key into `PRIVATE_KEY=` (make sure it has a small amount of free Sepolia ETH). Never commit `.env`.
3. Run:

```powershell
npm.cmd run deploy:sepolia:script
```

4. Copy the printed contract address (it starts with `0x...`).

### 3. Build or Run the Frontend

1. Open the `frontend` folder and copy `frontend/.env.example` to `frontend/.env`.
2. Optionally set `VITE_CONTRACT_ADDRESS` (defaults to `0x02Dc8392f0B7834F80bA2b0C4d938f3E31e62221`) and `VITE_SEPOLIA_RPC_URL`.
3. Install frontend packages and build or start the dev server:

```powershell
cd frontend
npm.cmd install
npm.cmd run build
```

You can also run `npm.cmd run dev` to preview changes locally before deploying to [https://www.mathsfunzama.website/](https://www.mathsfunzama.website/).
