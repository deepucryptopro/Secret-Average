// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {FHE, ebool, euint8, euint32, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title Secret Average — Confidential Guessing Game
/// @author Secret Average
/// @notice 2 to 8 players submit encrypted guesses from 0 to 100.
///         The player whose guess is closest to 2/3 of the average wins.
///         Supports both direct wallet transactions and gasless EIP-712 relayer submissions.
contract SecretAverage is ZamaEthereumConfig {
    /// @notice Lifecycle phases for each round.
    enum Phase {
        Open,
        Closed,
        Revealed
    }

    /// @notice Minimum number of players needed to close a round.
    uint8 public constant MIN_PLAYERS = 2;

    /// @notice Maximum number of players allowed per round.
    uint8 public constant MAX_PLAYERS = 8;

    /// @notice Highest allowed guess (guesses above 100 are clamped down to 100).
    uint32 public constant MAX_GUESS = 100;

    /// @notice Sentinel address representing the on-chain encrypted bot player.
    address public constant BOT_ADDRESS = address(0x0000000000000000000000000000000000000b07);

    /* solhint-disable gas-small-strings */
    bytes32 private constant EIP712_DOMAIN_TYPEHASH =
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");
    bytes32 private constant START_GUESS_PERMIT_TYPEHASH =
        keccak256(
            "StartGuessPermit(address player,uint256 durationSeconds,"
            "bytes32 guessHandle,uint256 nonce,uint256 deadline)"
        );
    bytes32 private constant GUESS_PERMIT_TYPEHASH =
        keccak256("GuessPermit(address player,uint256 roundId,bytes32 guessHandle,uint256 nonce,uint256 deadline)");
    /* solhint-enable gas-small-strings */
    uint256 private constant SECP256K1_HALF_N = 0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0;

    struct Round {
        Phase phase;
        uint256 deadline;
        address[] players;
        euint32[] guesses;
        euint32 encryptedSum;
        euint8 encryptedWinnerIndex;
        address winner;
        uint8 winnerIndex;
        uint32 revealedSum;
        uint32 revealedAverage;
    }

    /// @notice ID of the latest round (starts at 0 before the first round).
    uint256 public currentRoundId;

    /// @notice Tracks each round's state by round ID.
    mapping(uint256 roundId => Round roundData) private _rounds;

    /// @notice Prevents the same wallet address from submitting twice in one round.
    mapping(uint256 roundId => mapping(address player => bool submitted)) public hasSubmitted;

    /// @notice Replay-protection nonce for each player's gasless EIP-712 signatures.
    mapping(address player => uint256 nonce) public nonces;

    // -------------------------------------------------------------------------
    // Events (the frontend and future ESP32 hardware listen to these)
    // -------------------------------------------------------------------------

    /// @notice Emitted when a new round is opened.
    /// @param roundId The newly created round ID.
    /// @param deadline Unix timestamp after which the round can be closed.
    /// @param opener Address that started the round.
    event RoundOpened(uint256 indexed roundId, uint256 indexed deadline, address indexed opener);

    /// @notice Emitted when a player submits an encrypted guess.
    /// @param roundId The active round ID.
    /// @param player Address of the submitting player.
    /// @param playerCount Updated number of players in the round.
    event GuessSubmitted(uint256 indexed roundId, address indexed player, uint8 indexed playerCount);

    /// @notice Emitted when a round closes and encrypted results become decryptable.
    /// @param roundId The closed round ID.
    /// @param playerCount Total players in the round.
    event RoundClosed(uint256 indexed roundId, uint8 indexed playerCount);

    /// @notice Emitted when the winner and average are verified and revealed on-chain.
    /// @param roundId The revealed round ID.
    /// @param winner Address of the winning player.
    /// @param winnerIndex Zero-based index of the winner in the players list.
    /// @param average Revealed integer average of all clamped guesses.
    /// @param totalSum Revealed sum of all clamped guesses.
    event ResultRevealed(
        uint256 indexed roundId,
        address indexed winner,
        uint8 indexed winnerIndex,
        uint32 average,
        uint32 totalSum
    );

    // -------------------------------------------------------------------------
    // Custom Errors
    // -------------------------------------------------------------------------
    error InvalidDeadline();
    error PreviousRoundActive();
    error RoundDoesNotExist();
    error RoundNotOpen();
    error DeadlinePassed();
    error RoundFull();
    error AlreadySubmitted();
    error RoundStillActive();
    error TooFewPlayers();
    error BotNotNeeded();
    error RoundNotClosed();
    error InvalidWinnerIndex();
    error SignatureExpired();
    error InvalidSignature();

    // -------------------------------------------------------------------------
    // Game Flow Functions (Direct + Gasless Relayer)
    // -------------------------------------------------------------------------

    /// @notice Starts a new round that stays open until `deadline` (Unix timestamp).
    /// @param deadline Future timestamp after which anyone can close the round.
    /// @return roundId The newly created round number (1, 2, 3...).
    function startRound(uint256 deadline) external returns (uint256 roundId) {
        return _openRound(deadline, msg.sender);
    }

    /// @notice Starts a new round AND submits the caller's first encrypted guess in 1 transaction.
    /// @param durationSeconds Number of seconds the round stays open for other players.
    /// @param encryptedGuess Encrypted uint32 guess created with the Zama SDK.
    /// @param inputProof Zero-knowledge proof verifying the encrypted input.
    /// @return roundId The newly created round number.
    function startAndSubmitGuess(
        uint256 durationSeconds,
        externalEuint32 encryptedGuess,
        bytes calldata inputProof
    ) external returns (uint256 roundId) {
        if (durationSeconds == 0) {
            revert InvalidDeadline();
        }
        roundId = _openRound(block.timestamp + durationSeconds, msg.sender);
        Round storage r = _rounds[roundId];
        _submitClampedGuess(roundId, r, msg.sender, encryptedGuess, inputProof);
    }

    /// @notice Gasless version of `startAndSubmitGuess` submitted by a sponsor relayer for `player`.
    /// @param player Address of the player signing the free EIP-712 permit.
    /// @param durationSeconds Number of seconds the round stays open.
    /// @param encryptedGuess Encrypted uint32 guess bound to `msg.sender` (the relayer).
    /// @param inputProof Zero-knowledge proof verifying the encrypted input.
    /// @param sigDeadline Unix timestamp after which the EIP-712 signature expires.
    /// @param signature EIP-712 signature produced by `player` with zero gas.
    /// @return roundId The newly created round number.
    function startAndSubmitGuessFor(
        address player,
        uint256 durationSeconds,
        externalEuint32 encryptedGuess,
        bytes calldata inputProof,
        uint256 sigDeadline,
        bytes calldata signature
    ) external returns (uint256 roundId) {
        if (durationSeconds == 0) {
            revert InvalidDeadline();
        }
        if (block.timestamp > sigDeadline) {
            revert SignatureExpired();
        }

        uint256 nonce = nonces[player];
        ++nonces[player];

        bytes32 structHash = keccak256(
            abi.encode(
                START_GUESS_PERMIT_TYPEHASH,
                player,
                durationSeconds,
                externalEuint32.unwrap(encryptedGuess),
                nonce,
                sigDeadline
            )
        );
        _verifyPermit(structHash, player, signature);

        roundId = _openRound(block.timestamp + durationSeconds, player);
        Round storage r = _rounds[roundId];
        _submitClampedGuess(roundId, r, player, encryptedGuess, inputProof);
    }

    /// @notice Submits one encrypted guess (clamped to 0..100) for the given round.
    /// @param roundId The active round ID.
    /// @param encryptedGuess Encrypted uint32 guess created with the Zama SDK.
    /// @param inputProof Zero-knowledge proof verifying the encrypted input.
    function submitGuess(uint256 roundId, externalEuint32 encryptedGuess, bytes calldata inputProof) external {
        Round storage r = _getRoundOrRevert(roundId);
        _requireCanSubmit(roundId, r, msg.sender);
        _submitClampedGuess(roundId, r, msg.sender, encryptedGuess, inputProof);
    }

    /// @notice Gasless version of `submitGuess` submitted by a sponsor relayer for `player`.
    /// @param roundId The active round ID.
    /// @param player Address of the player signing the free EIP-712 permit.
    /// @param encryptedGuess Encrypted uint32 guess bound to `msg.sender` (the relayer).
    /// @param inputProof Zero-knowledge proof verifying the encrypted input.
    /// @param sigDeadline Unix timestamp after which the EIP-712 signature expires.
    /// @param signature EIP-712 signature produced by `player` with zero gas.
    function submitGuessFor(
        uint256 roundId,
        address player,
        externalEuint32 encryptedGuess,
        bytes calldata inputProof,
        uint256 sigDeadline,
        bytes calldata signature
    ) external {
        if (block.timestamp > sigDeadline) {
            revert SignatureExpired();
        }

        Round storage r = _getRoundOrRevert(roundId);
        _requireCanSubmit(roundId, r, player);

        uint256 nonce = nonces[player];
        ++nonces[player];

        bytes32 structHash = keccak256(
            abi.encode(
                GUESS_PERMIT_TYPEHASH,
                player,
                roundId,
                externalEuint32.unwrap(encryptedGuess),
                nonce,
                sigDeadline
            )
        );
        _verifyPermit(structHash, player, signature);

        _submitClampedGuess(roundId, r, player, encryptedGuess, inputProof);
    }

    /// @notice Closes an open round once the deadline passes OR max players (8) have joined.
    /// @param roundId The round ID to close.
    function closeRound(uint256 roundId) external {
        Round storage r = _getRoundOrRevert(roundId);

        if (r.phase != Phase.Open) {
            revert RoundNotOpen();
        }

        uint8 n = uint8(r.players.length);
        if (block.timestamp < r.deadline && n < MAX_PLAYERS) {
            revert RoundStillActive();
        }
        if (n < MIN_PLAYERS) {
            revert TooFewPlayers();
        }

        _finalizeClose(roundId, r, n);
    }

    /// @notice Adds an on-chain encrypted random bot guess (0..100) and closes the round in 1 transaction.
    /// @dev Useful when only 1 human player joined and no 2nd player was found.
    /// @param roundId The open round ID that currently has exactly 1 player.
    function closeWithBot(uint256 roundId) external {
        Round storage r = _getRoundOrRevert(roundId);

        if (r.phase != Phase.Open) {
            revert RoundNotOpen();
        }

        uint256 count = r.players.length;
        if (count == 0) {
            revert TooFewPlayers();
        }
        if (count > 1) {
            revert BotNotNeeded();
        }

        // Generate an encrypted random number in [0, 127] on-chain and map > 100 into [73, 99].
        euint32 rawBot = FHE.asEuint32(FHE.randEuint8(128));
        ebool overMax = FHE.gt(rawBot, MAX_GUESS);
        euint32 botGuess = FHE.select(overMax, FHE.sub(rawBot, uint32(28)), rawBot);

        r.guesses.push(botGuess);
        r.players.push(BOT_ADDRESS);

        r.encryptedSum = FHE.add(r.encryptedSum, botGuess);
        FHE.allowThis(r.encryptedSum);

        emit GuessSubmitted(roundId, BOT_ADDRESS, 2);

        _finalizeClose(roundId, r, 2);
    }

    /// @notice Verifies the off-chain KMS public decryption proof and stores the public winner & average.
    /// @param roundId The closed round ID.
    /// @param winnerIndex Decrypted index (0..n-1) of the winning player.
    /// @param totalSum Decrypted sum of all clamped guesses.
    /// @param decryptionProof KMS cryptographic proof returned by Zama SDK `publicDecrypt`.
    function revealResult(
        uint256 roundId,
        uint8 winnerIndex,
        uint32 totalSum,
        bytes calldata decryptionProof
    ) external {
        Round storage r = _getRoundOrRevert(roundId);

        if (r.phase != Phase.Closed) {
            revert RoundNotClosed();
        }
        if (!(winnerIndex < r.players.length)) {
            revert InvalidWinnerIndex();
        }

        // Handle order MUST match the order passed to publicDecrypt off-chain: [winnerIndex, sum].
        bytes32[] memory handles = new bytes32[](2);
        handles[0] = FHE.toBytes32(r.encryptedWinnerIndex);
        handles[1] = FHE.toBytes32(r.encryptedSum);

        bytes memory abiEncodedCleartexts = abi.encode(winnerIndex, totalSum);

        // Reverts automatically if the KMS proof does not match the handles and cleartexts.
        FHE.checkSignatures(handles, abiEncodedCleartexts, decryptionProof);

        r.phase = Phase.Revealed;
        r.winnerIndex = winnerIndex;
        r.winner = r.players[winnerIndex];
        r.revealedSum = totalSum;
        r.revealedAverage = uint32(totalSum / r.players.length);

        emit ResultRevealed(roundId, r.winner, winnerIndex, r.revealedAverage, totalSum);
    }

    // -------------------------------------------------------------------------
    // View Functions
    // -------------------------------------------------------------------------

    /// @notice Returns the EIP-712 domain separator used for gasless player signatures.
    /// @return Domain separator hash.
    function domainSeparator() public view returns (bytes32) {
        return
            keccak256(
                abi.encode(
                    EIP712_DOMAIN_TYPEHASH,
                    keccak256(bytes("SecretAverage")),
                    keccak256(bytes("1")),
                    block.chainid,
                    address(this)
                )
            );
    }

    /// @notice Returns the current phase, number of players, and deadline for a round.
    /// @param roundId The round ID to inspect.
    /// @return phase Current lifecycle phase (Open, Closed, or Revealed).
    /// @return playerCount Number of players who submitted a guess.
    /// @return deadline Unix timestamp deadline for submissions.
    function getRoundStatus(
        uint256 roundId
    ) external view returns (Phase phase, uint8 playerCount, uint256 deadline) {
        Round storage r = _getRoundOrRevert(roundId);
        return (r.phase, uint8(r.players.length), r.deadline);
    }

    /// @notice Returns how many players have submitted a guess in the given round.
    /// @param roundId The round ID to inspect.
    /// @return Number of submitted players.
    function getPlayerCount(uint256 roundId) external view returns (uint8) {
        Round storage r = _getRoundOrRevert(roundId);
        return uint8(r.players.length);
    }

    /// @notice Returns the Unix timestamp deadline for the given round.
    /// @param roundId The round ID to inspect.
    /// @return Unix timestamp deadline.
    function getDeadline(uint256 roundId) external view returns (uint256) {
        Round storage r = _getRoundOrRevert(roundId);
        return r.deadline;
    }

    /// @notice Returns the list of player wallet addresses who submitted (guesses remain hidden).
    /// @param roundId The round ID to inspect.
    /// @return Array of player addresses in submission order.
    function getPlayers(uint256 roundId) external view returns (address[] memory) {
        Round storage r = _getRoundOrRevert(roundId);
        return r.players;
    }

    /// @notice Returns the public result once revealed.
    /// @param roundId The round ID to inspect.
    /// @return isRevealed True if the round has been revealed on-chain.
    /// @return winner Address of the winning player (zero address if not revealed).
    /// @return winnerIndex Zero-based index of the winner.
    /// @return average Revealed integer average of all guesses.
    /// @return totalSum Revealed sum of all guesses.
    function getResult(
        uint256 roundId
    )
        external
        view
        returns (bool isRevealed, address winner, uint8 winnerIndex, uint32 average, uint32 totalSum)
    {
        Round storage r = _getRoundOrRevert(roundId);
        return (r.phase == Phase.Revealed, r.winner, r.winnerIndex, r.revealedAverage, r.revealedSum);
    }

    /// @notice Returns the bytes32 ciphertext handles needed for off-chain `publicDecrypt`.
    /// @param roundId The round ID to inspect.
    /// @return winnerIndexHandle Handle for the encrypted winner index.
    /// @return sumHandle Handle for the encrypted sum of guesses.
    function getEncryptedResultHandles(
        uint256 roundId
    ) external view returns (bytes32 winnerIndexHandle, bytes32 sumHandle) {
        Round storage r = _getRoundOrRevert(roundId);
        return (FHE.toBytes32(r.encryptedWinnerIndex), FHE.toBytes32(r.encryptedSum));
    }

    // -------------------------------------------------------------------------
    // Internal Helpers
    // -------------------------------------------------------------------------

    function _openRound(uint256 deadline, address opener) internal returns (uint256 roundId) {
        if (!(deadline > block.timestamp)) {
            revert InvalidDeadline();
        }

        // Allow starting a new round only if no previous round exists,
        // the previous round finished (Revealed), or its deadline passed with < 2 players.
        if (currentRoundId > 0) {
            Round storage prev = _rounds[currentRoundId];
            bool prevStalled = prev.phase == Phase.Open &&
                !(block.timestamp < prev.deadline) &&
                prev.players.length < MIN_PLAYERS;

            if (prev.phase != Phase.Revealed && !prevStalled) {
                revert PreviousRoundActive();
            }
        }

        ++currentRoundId;
        roundId = currentRoundId;

        Round storage r = _rounds[roundId];
        r.phase = Phase.Open;
        r.deadline = deadline;

        emit RoundOpened(roundId, deadline, opener);
    }

    function _submitClampedGuess(
        uint256 roundId,
        Round storage r,
        address player,
        externalEuint32 encryptedGuess,
        bytes calldata inputProof
    ) internal {
        hasSubmitted[roundId][player] = true;

        euint32 rawGuess = FHE.fromExternal(encryptedGuess, inputProof);

        // Clamp values > 100 down to 100 using FHE.select (unsigned values are already >= 0).
        ebool isOverMax = FHE.gt(rawGuess, MAX_GUESS);
        euint32 clampedGuess = FHE.select(isOverMax, FHE.asEuint32(MAX_GUESS), rawGuess);

        FHE.allowThis(clampedGuess);

        bool isFirst = r.players.length == 0;
        r.guesses.push(clampedGuess);
        r.players.push(player);

        // Assign directly for the first player to avoid an extra encrypted zero + addition.
        r.encryptedSum = isFirst ? clampedGuess : FHE.add(r.encryptedSum, clampedGuess);
        FHE.allowThis(r.encryptedSum);

        emit GuessSubmitted(roundId, player, uint8(r.players.length));
    }

    function _finalizeClose(uint256 roundId, Round storage r, uint8 n) internal {
        euint8 bestIdx = _computeEncryptedWinner(r, n);

        r.encryptedWinnerIndex = bestIdx;
        r.phase = Phase.Closed;

        // Mark ONLY the winner index and sum as publicly decryptable.
        FHE.makePubliclyDecryptable(r.encryptedWinnerIndex);
        FHE.makePubliclyDecryptable(r.encryptedSum);

        emit RoundClosed(roundId, n);
    }

    function _verifyPermit(bytes32 structHash, address expectedSigner, bytes calldata signature) internal view {
        if (signature.length != 65 || expectedSigner == address(0)) {
            revert InvalidSignature();
        }

        bytes32 r = bytes32(signature[0:32]);
        bytes32 s = bytes32(signature[32:64]);
        uint8 v = uint8(signature[64]);
        if (v < 27) {
            v += 27;
        }
        if (uint256(s) > SECP256K1_HALF_N || (v != 27 && v != 28)) {
            revert InvalidSignature();
        }

        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", domainSeparator(), structHash));
        address recovered = ecrecover(digest, v, r, s);
        if (recovered == address(0) || recovered != expectedSigner) {
            revert InvalidSignature();
        }
    }

    function _getRoundOrRevert(uint256 roundId) internal view returns (Round storage r) {
        if (roundId == 0 || roundId > currentRoundId) {
            revert RoundDoesNotExist();
        }
        return _rounds[roundId];
    }

    function _requireCanSubmit(uint256 roundId, Round storage r, address player) internal view {
        if (r.phase != Phase.Open) {
            revert RoundNotOpen();
        }
        if (!(block.timestamp < r.deadline)) {
            revert DeadlinePassed();
        }
        if (r.players.length > MAX_PLAYERS - 1) {
            revert RoundFull();
        }
        if (hasSubmitted[roundId][player]) {
            revert AlreadySubmitted();
        }
    }

    function _computeEncryptedWinner(Round storage r, uint8 n) internal returns (euint8 bestIdx) {
        // Formula: D_i = |3*n*x_i - 2*S|
        uint32 threeN = uint32(3) * uint32(n);
        euint32 twoSum = FHE.mul(r.encryptedSum, 2);

        euint32 bestDist = _absDiff(FHE.mul(r.guesses[0], threeN), twoSum);
        bestIdx = FHE.asEuint8(0);

        for (uint8 i = 1; i < n; ++i) {
            euint32 dist = _absDiff(FHE.mul(r.guesses[i], threeN), twoSum);
            // Strictly `<` ensures ties go to the earliest submitter!
            ebool isCloser = FHE.lt(dist, bestDist);
            bestDist = FHE.select(isCloser, dist, bestDist);
            bestIdx = FHE.select(isCloser, FHE.asEuint8(i), bestIdx);
        }
    }

    function _absDiff(euint32 a, euint32 b) internal returns (euint32) {
        return FHE.sub(FHE.max(a, b), FHE.min(a, b));
    }
}
