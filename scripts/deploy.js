// Deploy the contract. Local:  npx hardhat run scripts/deploy.js
// Sepolia:     npx hardhat run scripts/deploy.js --network sepolia
const { ethers } = require('hardhat');

async function main() {
  const Factory = await ethers.getContractFactory('LetterOfRecommendation');
  const contract = await Factory.deploy();
  await contract.waitForDeployment();
  console.log('LetterOfRecommendation deployed to:', await contract.getAddress());
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
