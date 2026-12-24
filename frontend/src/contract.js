import abi from './LetterOfRecommendation.abi.json';

// Paste the address printed by `npm run deploy:sepolia` (or a local deploy).
export const CONTRACT_ADDRESS =
  import.meta.env.VITE_CONTRACT_ADDRESS || '0xYourDeployedAddressHere';

export const CONTRACT_ABI = abi;

// Human-readable status labels matching the Solidity enum Status.
export const STATUS = ['None', 'Requested', 'Approved'];
