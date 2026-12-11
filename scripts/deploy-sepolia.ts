import "dotenv/config";
import { ethers, network } from "hardhat";

async function main() {
  if (network.name === "sepolia") {
    const privateKey = process.env.PRIVATE_KEY?.trim();
    if (!privateKey) {
      throw new Error(
        "Missing PRIVATE_KEY in .env file. Copy .env.example to .env and paste your wallet private key before deploying to Sepolia.",
      );
    }
  }

  const [deployer] = await ethers.getSigners();
  if (!deployer) {
    throw new Error("No deployer account found. Check your .env file.");
  }

  const balanceWei = await ethers.provider.getBalance(deployer.address);
  console.log(`Network:  ${network.name} (chainId: ${(await ethers.provider.getNetwork()).chainId})`);
  console.log(`Deployer: ${deployer.address}`);
  console.log(`Balance:  ${ethers.formatEther(balanceWei)} ETH`);

  if (balanceWei === 0n) {
    throw new Error("Deployer wallet has 0 ETH. Get free Sepolia testnet ETH from a faucet before deploying.");
  }

  console.log("Deploying SecretAverage...");
  const factory = await ethers.getContractFactory("SecretAverage");
  const contract = await factory.deploy();
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  console.log("--------------------------------------------------");
  console.log(`SecretAverage deployed to: ${address}`);
  console.log("Save this contract address for the frontend!");
  console.log("--------------------------------------------------");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
