// Deploys Countersign and prints the address. The deployer becomes the owner.
const hre = require('hardhat');

async function main() {
  const Countersign = await hre.ethers.getContractFactory('Countersign');
  const c = await Countersign.deploy();
  await c.waitForDeployment();
  const address = await c.getAddress();
  const [owner] = await hre.ethers.getSigners();
  console.log('Countersign deployed to:', address);
  console.log('Owner (institution):    ', owner.address);
  console.log('\nNext: authorize an issuer with');
  console.log(`  npx hardhat console --network <net>  →  (await ethers.getContractAt('Countersign','${address}')).addIssuer('<address>')`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
