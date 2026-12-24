const { expect } = require('chai');
const { ethers } = require('hardhat');

describe('LetterOfRecommendation', function () {
  let contract, owner, approver, other;

  beforeEach(async function () {
    [owner, approver, other] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory('LetterOfRecommendation');
    contract = await Factory.deploy();
  });

  it('sets the deployer as owner', async function () {
    expect(await contract.owner()).to.equal(owner.address);
  });

  it('adds a student and reads it back', async function () {
    await contract.addStudent('Asha', 'B.Tech CSE', 'asha@uni.edu');
    expect(await contract.studentCount()).to.equal(1n);
    const s = await contract.getStudent(1);
    expect(s.name).to.equal('Asha');
    expect(s.course).to.equal('B.Tech CSE');
    expect(s.status).to.equal(0n); // None
  });

  it('rejects an empty name', async function () {
    await expect(contract.addStudent('', 'x', 'y')).to.be.revertedWith('name required');
  });

  it('reverts reading a non-existent student', async function () {
    await expect(contract.getStudent(99)).to.be.revertedWith('student not found');
  });

  it('requests a recommendation', async function () {
    await contract.addStudent('Asha', 'CSE', 'a@uni.edu');
    await contract.requestRecommendation(1);
    expect((await contract.getStudent(1)).status).to.equal(1n); // Requested
  });

  it('cannot request twice', async function () {
    await contract.addStudent('Asha', 'CSE', 'a@uni.edu');
    await contract.requestRecommendation(1);
    await expect(contract.requestRecommendation(1)).to.be.revertedWith(
      'already requested/approved'
    );
  });

  it('only an authorized approver can approve', async function () {
    await contract.addStudent('Asha', 'CSE', 'a@uni.edu');
    await contract.requestRecommendation(1);

    // unauthorized approver is rejected
    await expect(
      contract.connect(approver).approveRecommendation(1)
    ).to.be.revertedWith('not authorized approver');

    // owner authorizes, then approval works and records who approved
    await contract.authorizeApprover(approver.address);
    await contract.connect(approver).approveRecommendation(1);
    const s = await contract.getStudent(1);
    expect(s.status).to.equal(2n); // Approved
    expect(s.approvedBy).to.equal(approver.address);
  });

  it('cannot approve before a request', async function () {
    await contract.addStudent('Asha', 'CSE', 'a@uni.edu');
    await contract.authorizeApprover(approver.address);
    await expect(
      contract.connect(approver).approveRecommendation(1)
    ).to.be.revertedWith('not in requested state');
  });

  it('only the owner can authorize approvers', async function () {
    await expect(
      contract.connect(other).authorizeApprover(other.address)
    ).to.be.revertedWith('not owner');
  });

  it('owner can deauthorize an approver', async function () {
    await contract.authorizeApprover(approver.address);
    expect(await contract.authorizedApprovers(approver.address)).to.equal(true);
    await contract.deauthorizeApprover(approver.address);
    expect(await contract.authorizedApprovers(approver.address)).to.equal(false);
  });
});
