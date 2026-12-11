import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  const deployedSecretAverage = await deploy("SecretAverage", {
    from: deployer,
    log: true,
  });

  console.log(`SecretAverage contract deployed at: ${deployedSecretAverage.address}`);
};

export default func;
func.id = "deploy_secretAverage";
func.tags = ["SecretAverage"];
