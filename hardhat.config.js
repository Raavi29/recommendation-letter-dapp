require('@nomicfoundation/hardhat-toolbox');

// Sepolia deployment config. Fill SEPOLIA_RPC_URL and PRIVATE_KEY in a .env
// file (never commit real keys). Without them, local tests still run fine.
const SEPOLIA_RPC_URL = process.env.SEPOLIA_RPC_URL || '';
const PRIVATE_KEY = process.env.PRIVATE_KEY || '';

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: '0.8.24',
  networks: {
    sepolia: {
      url: SEPOLIA_RPC_URL,
      accounts: PRIVATE_KEY ? [PRIVATE_KEY] : [],
    },
  },
};
