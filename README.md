# Countersign

A registry of **verifiable recommendation letters**. A professor writes a letter the
normal way — a PDF, an email, a page of text — and countersigns it by recording only its
hash on a blockchain. Anyone who later receives the letter can hash it themselves and ask
the registry three questions: *who signed this, when, and does it still count?*

The letter's words, and the student's name and email, never touch the chain. Only a
64-character fingerprint does. Change one character of the letter and the fingerprint no
longer matches, so a forged or edited letter simply fails to verify.

## Why this over "letters on a blockchain"

The obvious version of this project stores each student's name, course and email on-chain
in plain text and marks a status flag. That is the opposite of what you want: it publishes
personal data permanently and to everyone, while still not letting a recipient check the
actual letter they were handed. Countersign inverts it.

| | Naive on-chain letters | Countersign |
|---|---|---|
| What's stored on-chain | Name, email, course, status | Only `keccak256(letter)` |
| Personal data exposure | Public and permanent | None |
| Can a recipient verify the letter they hold? | No — there's no letter, just a flag | Yes — hash it and call `verify` |
| Tamper-evidence | None | One changed byte breaks the match |
| Expiry / revocation | No | Both |

## How it works

1. **The institution** deploys the contract and becomes the `owner`. It authorizes issuers
   (e.g. professors) with `addIssuer`.
2. **An issuer** computes `keccak256` of the finished letter file and calls
   `issue(hash, expiresAt)`. `expiresAt` is optional (`0` = never).
3. **A recipient** (an admissions office, an employer) hashes the file they received and
   calls `verify(hash)`. It returns whether the letter was issued, by whom, when, and
   whether it is still valid.
4. **Revocation** is live in two ways: an issuer or the owner can `revoke` a specific
   letter, and if the institution removes an issuer, *all* of that issuer's letters stop
   being valid at once. Authorization is checked at verification time, not frozen at issue
   time — a deliberate choice, documented on the `verify` function.

`verify` is a free, read-only call: anyone can check a letter without a wallet or gas.

## The contract

[`contracts/Countersign.sol`](contracts/Countersign.sol) — ~120 lines, custom errors,
events on every state change, no external dependencies. Covered by
[18 Hardhat tests](test/Countersign.test.js): ownership and issuer management, issuing and
its guards (stranger, double-issue, zero hash, past expiry), verification (unknown letter,
one-character tamper, expiry, issuer removal) and revocation (issuer, owner, stranger,
unknown, double-revoke).

```bash
npm install
npm test              # compiles and runs the 18 tests
```

## The command-line verifier

[`tools/countersign.js`](tools/countersign.js) hashes and checks a letter from a terminal.
`hash` works offline; the rest read `COUNTERSIGN_RPC_URL` and `COUNTERSIGN_ADDRESS` (and
`PRIVATE_KEY` for the two write commands).

```bash
node tools/countersign.js hash   letter.pdf          # print the fingerprint
node tools/countersign.js verify letter.pdf          # exit 0 if valid, 1 if not
node tools/countersign.js issue  letter.pdf --expires 1790000000
node tools/countersign.js revoke letter.pdf
```

## The verify page

[`frontend/index.html`](frontend/index.html) is a single self-contained page (ethers is
vendored, no build step, no CDN). Drop in a letter, paste the contract address and an RPC
endpoint, and it hashes the file in the browser and shows a verdict — **Verified**,
**Revoked**, **No longer valid**, or **Not in the registry**. The file is read locally and
never uploaded.

Open it with any static server:

```bash
cd frontend && python3 -m http.server 8099   # then visit http://localhost:8099
```

## Try the whole loop locally

```bash
npx hardhat node                               # a local chain, in one terminal
npx hardhat run scripts/deploy.js --network localhost
# authorize an issuer and issue a letter from the hardhat console, then verify with the CLI or page
```

## Deploying to a testnet

Put `SEPOLIA_RPC_URL` and a funded test key in a `.env` file (never commit real keys), then
`npm run deploy:sepolia`. The deployer becomes the institution/owner.

## Limits

This proves a letter's **origin and integrity**, not its truth — a genuine issuer can still
write a weak letter. Whoever holds the file can verify it, and whoever holds it can also
forward it, so Countersign is about authenticity, not access control. One institution, one
contract; issuers are identified by their Ethereum address, which the institution must map
to real people out of band.
