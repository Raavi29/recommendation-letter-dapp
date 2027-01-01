// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title  Countersign — a registry of verifiable recommendation letters
/// @notice An institution (the contract `owner`) authorizes issuers, e.g. the
///         professors who write recommendations. An issuer "countersigns" a
///         letter by recording only its keccak256 hash on-chain — never the
///         letter's text, and never the subject's name, email or any personal
///         data. Anyone later holding the letter file can hash it themselves and
///         ask the contract who issued it, when, and whether it is still valid.
/// @dev    A hash is considered *issued* iff its stored `issuer` is non-zero.
contract Countersign {
    struct Letter {
        address issuer;    // who countersigned this hash
        uint64  issuedAt;  // block timestamp at issue (unix seconds)
        uint64  expiresAt; // unix seconds after which it is stale; 0 = never
        bool    revoked;   // pulled back by the issuer or the owner
    }

    address public owner;
    mapping(address => bool) public isIssuer;
    mapping(bytes32 => Letter) private letters;

    event IssuerAdded(address indexed issuer);
    event IssuerRemoved(address indexed issuer);
    event OwnershipTransferred(address indexed from, address indexed to);
    event LetterIssued(bytes32 indexed letterHash, address indexed issuer, uint64 expiresAt);
    event LetterRevoked(bytes32 indexed letterHash, address indexed by);

    error NotOwner();
    error NotIssuer();
    error ZeroAddress();
    error ZeroHash();
    error AlreadyIssued();
    error UnknownLetter();
    error AlreadyRevoked();
    error NotPermitted();
    error BadExpiry();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    // --- issuer management (owner only) ---

    function addIssuer(address issuer) external onlyOwner {
        if (issuer == address(0)) revert ZeroAddress();
        isIssuer[issuer] = true;
        emit IssuerAdded(issuer);
    }

    function removeIssuer(address issuer) external onlyOwner {
        isIssuer[issuer] = false;
        emit IssuerRemoved(issuer);
    }

    function transferOwnership(address to) external onlyOwner {
        if (to == address(0)) revert ZeroAddress();
        emit OwnershipTransferred(owner, to);
        owner = to;
    }

    // --- issuing ---

    /// @notice Countersign a letter by its hash.
    /// @param letterHash keccak256 of the exact letter bytes, computed off-chain.
    /// @param expiresAt  unix seconds after which the letter is stale; 0 = never.
    function issue(bytes32 letterHash, uint64 expiresAt) external {
        if (!isIssuer[msg.sender]) revert NotIssuer();
        if (letterHash == bytes32(0)) revert ZeroHash();
        if (letters[letterHash].issuer != address(0)) revert AlreadyIssued();
        if (expiresAt != 0 && expiresAt <= block.timestamp) revert BadExpiry();
        letters[letterHash] = Letter({
            issuer: msg.sender,
            issuedAt: uint64(block.timestamp),
            expiresAt: expiresAt,
            revoked: false
        });
        emit LetterIssued(letterHash, msg.sender, expiresAt);
    }

    /// @notice The letter's issuer, or the owner, may revoke it.
    function revoke(bytes32 letterHash) external {
        Letter storage l = letters[letterHash];
        if (l.issuer == address(0)) revert UnknownLetter();
        if (msg.sender != l.issuer && msg.sender != owner) revert NotPermitted();
        if (l.revoked) revert AlreadyRevoked();
        l.revoked = true;
        emit LetterRevoked(letterHash, msg.sender);
    }

    // --- verification (free, read-only) ---

    /// @notice Everything a verifier needs about a letter hash.
    /// @return issued    whether this hash was ever countersigned
    /// @return valid     issued AND not revoked AND not expired AND the issuer is
    ///                   still authorized (authorization is live: if the owner
    ///                   removes an issuer, that issuer's letters stop being valid)
    /// @return issuer    who countersigned it
    /// @return issuedAt  unix seconds
    /// @return expiresAt unix seconds, 0 = never
    /// @return revoked   whether it was revoked
    function verify(bytes32 letterHash)
        external
        view
        returns (bool issued, bool valid, address issuer, uint64 issuedAt, uint64 expiresAt, bool revoked)
    {
        Letter storage l = letters[letterHash];
        issued = l.issuer != address(0);
        issuer = l.issuer;
        issuedAt = l.issuedAt;
        expiresAt = l.expiresAt;
        revoked = l.revoked;
        bool notExpired = l.expiresAt == 0 || block.timestamp <= l.expiresAt;
        valid = issued && !l.revoked && notExpired && isIssuer[l.issuer];
    }
}
