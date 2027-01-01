const { expect } = require('chai');
const { ethers } = require('hardhat');
const { time } = require('@nomicfoundation/hardhat-network-helpers');

// A letter is just bytes; we only ever put its hash on-chain.
const hashOf = (text) => ethers.keccak256(ethers.toUtf8Bytes(text));
const LETTER = hashOf('To whom it may concern: Mina is a careful, original engineer. — Prof. Asha');

describe('Countersign', function () {
  async function deploy() {
    const [owner, prof, otherProf, student, stranger] = await ethers.getSigners();
    const C = await ethers.getContractFactory('Countersign');
    const c = await C.deploy();
    await c.waitForDeployment();
    return { c, owner, prof, otherProf, student, stranger };
  }

  it('makes the deployer the owner', async function () {
    const { c, owner } = await deploy();
    expect(await c.owner()).to.equal(owner.address);
  });

  describe('issuer management', function () {
    it('only the owner can add or remove issuers', async function () {
      const { c, prof, stranger } = await deploy();
      await expect(c.connect(stranger).addIssuer(prof.address)).to.be.revertedWithCustomError(c, 'NotOwner');
      await expect(c.addIssuer(prof.address)).to.emit(c, 'IssuerAdded').withArgs(prof.address);
      expect(await c.isIssuer(prof.address)).to.equal(true);
      await expect(c.removeIssuer(prof.address)).to.emit(c, 'IssuerRemoved').withArgs(prof.address);
      expect(await c.isIssuer(prof.address)).to.equal(false);
    });

    it('rejects the zero address as an issuer', async function () {
      const { c } = await deploy();
      await expect(c.addIssuer(ethers.ZeroAddress)).to.be.revertedWithCustomError(c, 'ZeroAddress');
    });

    it('transfers ownership', async function () {
      const { c, owner, prof } = await deploy();
      await expect(c.transferOwnership(prof.address))
        .to.emit(c, 'OwnershipTransferred').withArgs(owner.address, prof.address);
      expect(await c.owner()).to.equal(prof.address);
    });
  });

  describe('issuing', function () {
    it('an authorized issuer can countersign a letter hash', async function () {
      const { c, prof } = await deploy();
      await c.addIssuer(prof.address);
      await expect(c.connect(prof).issue(LETTER, 0))
        .to.emit(c, 'LetterIssued').withArgs(LETTER, prof.address, 0);
      const v = await c.verify(LETTER);
      expect(v.issued).to.equal(true);
      expect(v.valid).to.equal(true);
      expect(v.issuer).to.equal(prof.address);
      expect(v.revoked).to.equal(false);
    });

    it('a stranger cannot issue', async function () {
      const { c, stranger } = await deploy();
      await expect(c.connect(stranger).issue(LETTER, 0)).to.be.revertedWithCustomError(c, 'NotIssuer');
    });

    it('the same letter cannot be issued twice', async function () {
      const { c, prof } = await deploy();
      await c.addIssuer(prof.address);
      await c.connect(prof).issue(LETTER, 0);
      await expect(c.connect(prof).issue(LETTER, 0)).to.be.revertedWithCustomError(c, 'AlreadyIssued');
    });

    it('rejects the zero hash', async function () {
      const { c, prof } = await deploy();
      await c.addIssuer(prof.address);
      await expect(c.connect(prof).issue(ethers.ZeroHash, 0)).to.be.revertedWithCustomError(c, 'ZeroHash');
    });

    it('rejects an expiry already in the past', async function () {
      const { c, prof } = await deploy();
      await c.addIssuer(prof.address);
      const past = (await time.latest()) - 10;
      await expect(c.connect(prof).issue(LETTER, past)).to.be.revertedWithCustomError(c, 'BadExpiry');
    });
  });

  describe('verifying', function () {
    it('an unknown letter is neither issued nor valid', async function () {
      const { c } = await deploy();
      const v = await c.verify(hashOf('a letter nobody signed'));
      expect(v.issued).to.equal(false);
      expect(v.valid).to.equal(false);
      expect(v.issuer).to.equal(ethers.ZeroAddress);
    });

    it('a letter whose text changed by one character does not verify', async function () {
      const { c, prof } = await deploy();
      await c.addIssuer(prof.address);
      await c.connect(prof).issue(LETTER, 0);
      const tampered = hashOf('To whom it may concern: Mina is a careful, original engineer. — Prof. asha');
      expect((await c.verify(tampered)).issued).to.equal(false);
    });

    it('an expired letter is issued but not valid', async function () {
      const { c, prof } = await deploy();
      await c.addIssuer(prof.address);
      const soon = (await time.latest()) + 3600;
      await c.connect(prof).issue(LETTER, soon);
      expect((await c.verify(LETTER)).valid).to.equal(true);
      await time.increaseTo(soon + 1);
      const v = await c.verify(LETTER);
      expect(v.issued).to.equal(true);
      expect(v.valid).to.equal(false);
    });

    it('removing an issuer invalidates their letters (live authorization)', async function () {
      const { c, prof } = await deploy();
      await c.addIssuer(prof.address);
      await c.connect(prof).issue(LETTER, 0);
      expect((await c.verify(LETTER)).valid).to.equal(true);
      await c.removeIssuer(prof.address);
      const v = await c.verify(LETTER);
      expect(v.issued).to.equal(true);   // the record stands
      expect(v.valid).to.equal(false);   // but it no longer counts
    });
  });

  describe('revoking', function () {
    it('the issuer can revoke their own letter', async function () {
      const { c, prof } = await deploy();
      await c.addIssuer(prof.address);
      await c.connect(prof).issue(LETTER, 0);
      await expect(c.connect(prof).revoke(LETTER)).to.emit(c, 'LetterRevoked').withArgs(LETTER, prof.address);
      expect((await c.verify(LETTER)).valid).to.equal(false);
    });

    it('the owner can revoke any letter', async function () {
      const { c, owner, prof } = await deploy();
      await c.addIssuer(prof.address);
      await c.connect(prof).issue(LETTER, 0);
      await expect(c.revoke(LETTER)).to.emit(c, 'LetterRevoked').withArgs(LETTER, owner.address);
    });

    it('a stranger cannot revoke', async function () {
      const { c, prof, stranger } = await deploy();
      await c.addIssuer(prof.address);
      await c.connect(prof).issue(LETTER, 0);
      await expect(c.connect(stranger).revoke(LETTER)).to.be.revertedWithCustomError(c, 'NotPermitted');
    });

    it('cannot revoke an unknown letter', async function () {
      const { c } = await deploy();
      await expect(c.revoke(LETTER)).to.be.revertedWithCustomError(c, 'UnknownLetter');
    });

    it('cannot revoke twice', async function () {
      const { c, prof } = await deploy();
      await c.addIssuer(prof.address);
      await c.connect(prof).issue(LETTER, 0);
      await c.connect(prof).revoke(LETTER);
      await expect(c.connect(prof).revoke(LETTER)).to.be.revertedWithCustomError(c, 'AlreadyRevoked');
    });
  });
});
