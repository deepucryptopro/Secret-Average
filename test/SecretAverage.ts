import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { SecretAverage, SecretAverage__factory } from "../types";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
  carol: HardhatEthersSigner;
  players: HardhatEthersSigner[];
};

async function deployFixture() {
  const factory = (await ethers.getContractFactory("SecretAverage")) as SecretAverage__factory;
  const contract = (await factory.deploy()) as SecretAverage;
  const contractAddress = await contract.getAddress();
  return { contract, contractAddress };
}

async function encryptGuess(contractAddress: string, signer: HardhatEthersSigner, guess: number) {
  return fhevm.createEncryptedInput(contractAddress, signer.address).add32(guess).encrypt();
}

async function decryptAndReveal(contract: SecretAverage, roundId: bigint) {
  const [winnerHandle, sumHandle] = await contract.getEncryptedResultHandles(roundId);
  const decrypted = await fhevm.publicDecrypt([winnerHandle, sumHandle]);

  const winnerIndex = Number(decrypted.clearValues[winnerHandle as `0x${string}`]);
  const totalSum = Number(decrypted.clearValues[sumHandle as `0x${string}`]);

  const tx = await contract.revealResult(roundId, winnerIndex, totalSum, decrypted.decryptionProof);
  await tx.wait();

  return { winnerIndex, totalSum, tx };
}

describe("SecretAverage", function () {
  let signers: Signers;
  let contract: SecretAverage;
  let contractAddress: string;

  before(async function () {
    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = {
      deployer: ethSigners[0],
      alice: ethSigners[1],
      bob: ethSigners[2],
      carol: ethSigners[3],
      players: ethSigners.slice(1, 9),
    };
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      console.warn("This hardhat test suite cannot run on Sepolia Testnet");
      this.skip();
    }
    ({ contract, contractAddress } = await deployFixture());
  });

  it("plays a normal round and reveals the closest guess to 2/3 of the average", async function () {
    const now = await time.latest();
    const deadline = now + 300;

    await expect(contract.connect(signers.deployer).startRound(deadline))
      .to.emit(contract, "RoundOpened")
      .withArgs(1n, deadline, signers.deployer.address);

    // Guesses: Alice=60, Bob=22, Carol=38 -> Sum=120, Avg=40, 2/3 Avg=26.67
    // Closest guess is Bob (22, index 1).
    const guesses = [60, 22, 38];
    const participants = [signers.alice, signers.bob, signers.carol];

    for (let i = 0; i < participants.length; i++) {
      const enc = await encryptGuess(contractAddress, participants[i], guesses[i]);
      await expect(contract.connect(participants[i]).submitGuess(1n, enc.handles[0], enc.inputProof))
        .to.emit(contract, "GuessSubmitted")
        .withArgs(1n, participants[i].address, i + 1);
    }

    expect(await contract.getPlayerCount(1n)).to.eq(3);
    expect(await contract.getPlayers(1n)).to.deep.eq([
      signers.alice.address,
      signers.bob.address,
      signers.carol.address,
    ]);

    // Cannot close before deadline when fewer than 8 players
    await expect(contract.closeRound(1n)).to.be.revertedWithCustomError(contract, "RoundStillActive");

    // Advance past deadline and close
    await time.increaseTo(deadline + 1);
    await expect(contract.closeRound(1n)).to.emit(contract, "RoundClosed").withArgs(1n, 3);

    const [phaseBeforeReveal] = await contract.getRoundStatus(1n);
    expect(phaseBeforeReveal).to.eq(1); // Phase.Closed

    // Public decryption + on-chain verification
    const [winnerHandle, sumHandle] = await contract.getEncryptedResultHandles(1n);
    const decrypted = await fhevm.publicDecrypt([winnerHandle, sumHandle]);
    const winnerIndex = Number(decrypted.clearValues[winnerHandle as `0x${string}`]);
    const totalSum = Number(decrypted.clearValues[sumHandle as `0x${string}`]);

    await expect(contract.revealResult(1n, winnerIndex, totalSum, decrypted.decryptionProof))
      .to.emit(contract, "ResultRevealed")
      .withArgs(1n, signers.bob.address, 1, 40, 120);

    const [isRevealed, winner, idx, average, sum] = await contract.getResult(1n);
    expect(isRevealed).to.eq(true);
    expect(winner).to.eq(signers.bob.address);
    expect(idx).to.eq(1);
    expect(average).to.eq(40);
    expect(sum).to.eq(120);
  });

  it("breaks ties in favor of the earliest submitter", async function () {
    const now = await time.latest();
    const deadline = now + 300;
    await contract.startRound(deadline);

    // Guesses: Alice=50, Bob=10, Carol=30 -> Sum=90, Avg=30, 2/3 Avg=20
    // Distances D_i = |9*x_i - 180|:
    //   Alice (50): 270
    //   Bob   (10):  90  <-- tied closest, submitted earlier!
    //   Carol (30):  90  <-- tied closest, submitted later
    const participants = [signers.alice, signers.bob, signers.carol];
    const guesses = [50, 10, 30];

    for (let i = 0; i < participants.length; i++) {
      const enc = await encryptGuess(contractAddress, participants[i], guesses[i]);
      await contract.connect(participants[i]).submitGuess(1n, enc.handles[0], enc.inputProof);
    }

    await time.increaseTo(deadline + 1);
    await contract.closeRound(1n);
    await decryptAndReveal(contract, 1n);

    const [, winner, winnerIndex, average, totalSum] = await contract.getResult(1n);
    expect(winner).to.eq(signers.bob.address);
    expect(winnerIndex).to.eq(1);
    expect(average).to.eq(30);
    expect(totalSum).to.eq(90);
  });

  it("rejects duplicate submissions from the same address in one round", async function () {
    const now = await time.latest();
    await contract.startRound(now + 300);

    const enc1 = await encryptGuess(contractAddress, signers.alice, 25);
    await contract.connect(signers.alice).submitGuess(1n, enc1.handles[0], enc1.inputProof);

    const enc2 = await encryptGuess(contractAddress, signers.alice, 50);
    await expect(
      contract.connect(signers.alice).submitGuess(1n, enc2.handles[0], enc2.inputProof),
    ).to.be.revertedWithCustomError(contract, "AlreadySubmitted");
  });

  it("clamps out-of-range guesses (> 100) down to 100 confidentially", async function () {
    const now = await time.latest();
    const deadline = now + 300;
    await contract.startRound(deadline);

    // Alice submits 250 (out of range -> clamped to 100); Bob submits 50.
    // Clamped sum = 100 + 50 = 150 -> Avg = 75, 2/3 Avg = 50 -> Bob (50) wins with distance 0.
    const encAlice = await encryptGuess(contractAddress, signers.alice, 250);
    await contract.connect(signers.alice).submitGuess(1n, encAlice.handles[0], encAlice.inputProof);

    const encBob = await encryptGuess(contractAddress, signers.bob, 50);
    await contract.connect(signers.bob).submitGuess(1n, encBob.handles[0], encBob.inputProof);

    await time.increaseTo(deadline + 1);
    await contract.closeRound(1n);
    await decryptAndReveal(contract, 1n);

    const [, winner, winnerIndex, average, totalSum] = await contract.getResult(1n);
    expect(totalSum).to.eq(150);
    expect(average).to.eq(75);
    expect(winner).to.eq(signers.bob.address);
    expect(winnerIndex).to.eq(1);
  });

  it("rejects closing a round with fewer than 2 players and allows starting a new round", async function () {
    const now = await time.latest();
    const deadline1 = now + 300;
    await contract.startRound(deadline1);

    // 0 players -> cannot close
    await time.increaseTo(deadline1 + 1);
    await expect(contract.closeRound(1n)).to.be.revertedWithCustomError(contract, "TooFewPlayers");

    // Start round 2 because round 1 stalled with < 2 players
    const deadline2 = (await time.latest()) + 300;
    await contract.startRound(deadline2);

    // 1 player -> still cannot close
    const encAlice = await encryptGuess(contractAddress, signers.alice, 42);
    await contract.connect(signers.alice).submitGuess(2n, encAlice.handles[0], encAlice.inputProof);

    await time.increaseTo(deadline2 + 1);
    await expect(contract.closeRound(2n)).to.be.revertedWithCustomError(contract, "TooFewPlayers");

    // Can start round 3 cleanly after round 2 stalled
    const deadline3 = (await time.latest()) + 300;
    await expect(contract.startRound(deadline3)).to.emit(contract, "RoundOpened");
  });

  it("allows closing early when 8 (MAX_PLAYERS) players submit", async function () {
    const now = await time.latest();
    const deadline = now + 3600;
    await contract.startRound(deadline);

    // 8 players submit guesses; player index 3 guesses 20 (closest to 2/3 of avg)
    const guesses = [100, 90, 80, 20, 0, 10, 5, 15]; // sum = 320, avg = 40, 2/3 avg = 26.67
    for (let i = 0; i < 8; i++) {
      const enc = await encryptGuess(contractAddress, signers.players[i], guesses[i]);
      await contract.connect(signers.players[i]).submitGuess(1n, enc.handles[0], enc.inputProof);
    }

    // Close immediately before deadline because all 8 slots are full
    await expect(contract.closeRound(1n)).to.emit(contract, "RoundClosed").withArgs(1n, 8);
    await decryptAndReveal(contract, 1n);

    const [, winner, winnerIndex, average, totalSum] = await contract.getResult(1n);
    expect(totalSum).to.eq(320);
    expect(average).to.eq(40);
    expect(winnerIndex).to.eq(3);
    expect(winner).to.eq(signers.players[3].address);
  });

  it("rejects revealResult if cleartext values are tampered with", async function () {
    const now = await time.latest();
    const deadline = now + 300;
    await contract.startRound(deadline);

    const encAlice = await encryptGuess(contractAddress, signers.alice, 20);
    const encBob = await encryptGuess(contractAddress, signers.bob, 80);
    await contract.connect(signers.alice).submitGuess(1n, encAlice.handles[0], encAlice.inputProof);
    await contract.connect(signers.bob).submitGuess(1n, encBob.handles[0], encBob.inputProof);

    await time.increaseTo(deadline + 1);
    await contract.closeRound(1n);

    const [winnerHandle, sumHandle] = await contract.getEncryptedResultHandles(1n);
    const decrypted = await fhevm.publicDecrypt([winnerHandle, sumHandle]);

    // Try claiming Bob (index 1) won instead of Alice (index 0)
    await expect(contract.revealResult(1n, 1, 100, decrypted.decryptionProof)).to.be.reverted;
  });

  it("starts a round and submits the first guess in 1 transaction", async function () {
    const encAlice = await encryptGuess(contractAddress, signers.alice, 33);
    await expect(contract.connect(signers.alice).startAndSubmitGuess(300, encAlice.handles[0], encAlice.inputProof))
      .to.emit(contract, "RoundOpened")
      .and.to.emit(contract, "GuessSubmitted")
      .withArgs(1n, signers.alice.address, 1);

    expect(await contract.currentRoundId()).to.eq(1n);
    expect(await contract.getPlayerCount(1n)).to.eq(1);
    expect(await contract.hasSubmitted(1n, signers.alice.address)).to.eq(true);
  });

  it("adds an on-chain encrypted bot guess and closes in 1 transaction when no 2nd player joins", async function () {
    const encAlice = await encryptGuess(contractAddress, signers.alice, 40);
    await contract.connect(signers.alice).startAndSubmitGuess(300, encAlice.handles[0], encAlice.inputProof);

    const botAddress = await contract.BOT_ADDRESS();
    await expect(contract.connect(signers.alice).closeWithBot(1n))
      .to.emit(contract, "GuessSubmitted")
      .withArgs(1n, botAddress, 2)
      .and.to.emit(contract, "RoundClosed")
      .withArgs(1n, 2);

    const { totalSum } = await decryptAndReveal(contract, 1n);
    const botGuess = totalSum - 40;
    expect(botGuess).to.be.greaterThanOrEqual(0);
    expect(botGuess).to.be.lessThanOrEqual(100);

    const [isRevealed, winner] = await contract.getResult(1n);
    expect(isRevealed).to.eq(true);
    expect([signers.alice.address, botAddress]).to.include(winner);
  });

  it("rejects closeWithBot when 0 players or 2+ players have joined", async function () {
    const now = await time.latest();
    await contract.startRound(now + 300);

    await expect(contract.closeWithBot(1n)).to.be.revertedWithCustomError(contract, "TooFewPlayers");

    const encAlice = await encryptGuess(contractAddress, signers.alice, 20);
    const encBob = await encryptGuess(contractAddress, signers.bob, 30);
    await contract.connect(signers.alice).submitGuess(1n, encAlice.handles[0], encAlice.inputProof);
    await contract.connect(signers.bob).submitGuess(1n, encBob.handles[0], encBob.inputProof);

    await expect(contract.closeWithBot(1n)).to.be.revertedWithCustomError(contract, "BotNotNeeded");
  });

  it("supports gasless startAndSubmitGuessFor and submitGuessFor via EIP-712 relayer signatures", async function () {
    const relayer = signers.deployer;
    const network = await ethers.provider.getNetwork();
    const domain = {
      name: "SecretAverage",
      version: "1",
      chainId: network.chainId,
      verifyingContract: contractAddress,
    };

    const sigDeadline = BigInt((await time.latest()) + 600);

    // Player 1 (Alice) encrypts bound to the relayer's address and signs a 0-gas EIP-712 permit.
    const encAlice = await encryptGuess(contractAddress, relayer, 20);
    const aliceNonce = await contract.nonces(signers.alice.address);
    const startSig = await signers.alice.signTypedData(
      domain,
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
        player: signers.alice.address,
        durationSeconds: 300n,
        guessHandle: ethers.hexlify(encAlice.handles[0]),
        nonce: aliceNonce,
        deadline: sigDeadline,
      },
    );

    await expect(
      contract
        .connect(relayer)
        .startAndSubmitGuessFor(signers.alice.address, 300, encAlice.handles[0], encAlice.inputProof, sigDeadline, startSig),
    )
      .to.emit(contract, "GuessSubmitted")
      .withArgs(1n, signers.alice.address, 1);

    // Player 2 (Bob) encrypts bound to relayer and signs GuessPermit.
    const encBob = await encryptGuess(contractAddress, relayer, 70);
    const bobNonce = await contract.nonces(signers.bob.address);
    const guessSig = await signers.bob.signTypedData(
      domain,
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
        player: signers.bob.address,
        roundId: 1n,
        guessHandle: ethers.hexlify(encBob.handles[0]),
        nonce: bobNonce,
        deadline: sigDeadline,
      },
    );

    await expect(
      contract
        .connect(relayer)
        .submitGuessFor(1n, signers.bob.address, encBob.handles[0], encBob.inputProof, sigDeadline, guessSig),
    )
      .to.emit(contract, "GuessSubmitted")
      .withArgs(1n, signers.bob.address, 2);

    // Close & reveal (relayer can pay gas for these too!)
    await time.increaseTo(Number(sigDeadline) + 1);
    await contract.connect(relayer).closeRound(1n);
    await decryptAndReveal(contract, 1n);

    // Avg = (20+70)/2 = 45, 2/3 avg = 30 -> Alice (20) is closer than Bob (70).
    const [isRevealed, winner, , average, totalSum] = await contract.getResult(1n);
    expect(isRevealed).to.eq(true);
    expect(winner).to.eq(signers.alice.address);
    expect(average).to.eq(45);
    expect(totalSum).to.eq(90);
  });

  it("rejects replayed or forged EIP-712 gasless permits", async function () {
    const relayer = signers.deployer;
    const network = await ethers.provider.getNetwork();
    const domain = {
      name: "SecretAverage",
      version: "1",
      chainId: network.chainId,
      verifyingContract: contractAddress,
    };

    const sigDeadline = BigInt((await time.latest()) + 600);
    const encAlice = await encryptGuess(contractAddress, relayer, 25);

    // Bob tries to sign claiming to be Alice
    const forgedSig = await signers.bob.signTypedData(
      domain,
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
        player: signers.alice.address,
        durationSeconds: 300n,
        guessHandle: ethers.hexlify(encAlice.handles[0]),
        nonce: 0n,
        deadline: sigDeadline,
      },
    );

    await expect(
      contract
        .connect(relayer)
        .startAndSubmitGuessFor(
          signers.alice.address,
          300,
          encAlice.handles[0],
          encAlice.inputProof,
          sigDeadline,
          forgedSig,
        ),
    ).to.be.revertedWithCustomError(contract, "InvalidSignature");
  });
});
