#!/usr/bin/env node
/*
 * countersign — a tiny client for the Countersign registry.
 *
 *   node tools/countersign.js hash   <file>
 *   node tools/countersign.js verify <file>
 *   node tools/countersign.js issue  <file> [--expires <unix-seconds>]
 *   node tools/countersign.js revoke <file>
 *
 * hash works offline. verify/issue/revoke read these environment variables:
 *   COUNTERSIGN_RPC_URL   an Ethereum JSON-RPC endpoint
 *   COUNTERSIGN_ADDRESS   the deployed Countersign contract address
 *   PRIVATE_KEY           a signer's key (issue and revoke only)
 *
 * Only the file's keccak256 hash ever leaves this machine. The letter itself
 * never touches the chain.
 */
const fs = require('fs');
const { ethers } = require('ethers');

const ABI = [
  'function issue(bytes32 letterHash, uint64 expiresAt)',
  'function revoke(bytes32 letterHash)',
  'function verify(bytes32 letterHash) view returns (bool issued, bool valid, address issuer, uint64 issuedAt, uint64 expiresAt, bool revoked)',
];

function hashFile(path) {
  return ethers.keccak256(fs.readFileSync(path)); // hashes the exact bytes
}

function readProvider() {
  const url = process.env.COUNTERSIGN_RPC_URL;
  const address = process.env.COUNTERSIGN_ADDRESS;
  if (!url || !address) throw new Error('set COUNTERSIGN_RPC_URL and COUNTERSIGN_ADDRESS');
  return { provider: new ethers.JsonRpcProvider(url), address };
}

function fmtTime(sec) {
  return sec === 0n ? 'never' : new Date(Number(sec) * 1000).toISOString();
}

async function main() {
  const [cmd, file, ...rest] = process.argv.slice(2);
  if (!cmd || !file) {
    console.error('usage: countersign <hash|verify|issue|revoke> <file> [--expires <unix-seconds>]');
    process.exit(2);
  }
  const letterHash = hashFile(file);

  if (cmd === 'hash') {
    console.log(letterHash);
    return;
  }

  if (cmd === 'verify') {
    const { provider, address } = readProvider();
    const c = new ethers.Contract(address, ABI, provider);
    const v = await c.verify(letterHash);
    console.log('hash:     ', letterHash);
    console.log('issued:   ', v.issued);
    console.log('valid:    ', v.valid);
    if (v.issued) {
      console.log('issuer:   ', v.issuer);
      console.log('issued at:', fmtTime(v.issuedAt));
      console.log('expires:  ', fmtTime(v.expiresAt));
      console.log('revoked:  ', v.revoked);
    }
    process.exit(v.valid ? 0 : 1); // exit code doubles as a check result
  }

  if (cmd === 'issue' || cmd === 'revoke') {
    const { provider, address } = readProvider();
    if (!process.env.PRIVATE_KEY) throw new Error('set PRIVATE_KEY to issue or revoke');
    const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
    const c = new ethers.Contract(address, ABI, wallet);
    if (cmd === 'issue') {
      let expires = 0n;
      const i = rest.indexOf('--expires');
      if (i !== -1) expires = BigInt(rest[i + 1]);
      const tx = await c.issue(letterHash, expires);
      console.log('issuing', letterHash, 'tx', tx.hash);
      await tx.wait();
    } else {
      const tx = await c.revoke(letterHash);
      console.log('revoking', letterHash, 'tx', tx.hash);
      await tx.wait();
    }
    console.log('done');
    return;
  }

  console.error('unknown command:', cmd);
  process.exit(2);
}

main().catch((e) => { console.error('error:', e.message); process.exit(1); });
