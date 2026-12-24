// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

/// @title Dead Threads tip registry (BSC testnet)
/// @notice A public list of proven links between two BNB Chain tokens.
/// @dev It describes transactions, not people. Holds no money. Nothing about the tipster or the Zcash payment may be
/// passed in: no Zcash txid, claim code, deposit time or refund address. Records are published in batches at fixed
/// times and in a shuffled order, so a record's time and place say little about when its deposit arrived.
contract TipRegistry is Ownable2Step, Pausable {
    struct Tip {
        bytes32 tipId; // random, made for this record only. Never derived from the claim code
        address tokenA; // the lower address
        address tokenB; // the higher address
        bytes32 proofHash; // see proofHashOf
    }

    uint256 public constant MAX_BATCH = 50;

    /// @notice The only address that can add records. The owner can replace it.
    address public operator;
    uint256 public tipCount;

    mapping(bytes32 tipId => Tip) private _tips;
    /// @notice The record for a pair, or zero if there is none. The key comes from pairKeyOf.
    mapping(bytes32 pairKey => bytes32 tipId) public tipOfPair;

    event TipRecorded(bytes32 indexed tipId, address indexed tokenA, address indexed tokenB, bytes32 proofHash);
    event BatchRecorded(uint256 count);
    event OperatorChanged(address indexed previous, address indexed current);

    error WrongChain(uint256 chainId);
    error NotOperator(address caller);
    error ZeroOperator();
    error BadBatchSize(uint256 size);
    error EmptyTipId();
    error EmptyProof();
    error BadTokenOrder(address tokenA, address tokenB);
    error TipIdUsed(bytes32 tipId);
    error PairAlreadyRecorded(address tokenA, address tokenB);
    error ProofNotSorted();

    constructor(address owner_, address operator_) Ownable(owner_) {
        // 97 is BSC testnet, 31337 a local test chain. It can't be deployed to mainnet by mistake.
        if (block.chainid != 97 && block.chainid != 31337) revert WrongChain(block.chainid);
        _setOperator(operator_);
    }

    /// @notice Adds a batch. If one record is bad, none are added.
    function recordBatch(Tip[] calldata tips) external whenNotPaused {
        if (msg.sender != operator) revert NotOperator(msg.sender);
        uint256 size = tips.length;
        if (size == 0 || size > MAX_BATCH) revert BadBatchSize(size);

        for (uint256 i = 0; i < size; ++i) {
            Tip calldata t = tips[i];
            if (t.tipId == bytes32(0)) revert EmptyTipId();
            if (t.proofHash == bytes32(0)) revert EmptyProof();
            // One order only, so a pair can't be recorded twice by swapping its tokens
            if (t.tokenA == address(0) || t.tokenA >= t.tokenB) revert BadTokenOrder(t.tokenA, t.tokenB);
            if (_tips[t.tipId].tipId != bytes32(0)) revert TipIdUsed(t.tipId);
            bytes32 key = pairKeyOf(t.tokenA, t.tokenB);
            if (tipOfPair[key] != bytes32(0)) revert PairAlreadyRecorded(t.tokenA, t.tokenB);

            _tips[t.tipId] = t;
            tipOfPair[key] = t.tipId;
            emit TipRecorded(t.tipId, t.tokenA, t.tokenB, t.proofHash);
        }
        tipCount += size;
        emit BatchRecorded(size);
    }

    /// @notice The record with this ID. Every field is zero if there is none.
    function getTip(bytes32 tipId) external view returns (Tip memory) {
        return _tips[tipId];
    }

    /// @notice The record linking two tokens, in either order. Every field is zero if there is none,
    /// which only means nobody has proven a link. It does not mean the tokens are safe.
    function getLink(address x, address y) external view returns (Tip memory) {
        return _tips[tipOfPair[x < y ? pairKeyOf(x, y) : pairKeyOf(y, x)]];
    }

    /// @notice Key of a pair. The lower address goes first.
    function pairKeyOf(address tokenA, address tokenB) public pure returns (bytes32) {
        return keccak256(abi.encode(tokenA, tokenB));
    }

    /// @notice Lets anyone check a proof: pass the published BNB transaction hashes, lowest first, without repeats.
    function proofHashOf(address tokenA, address tokenB, bytes32[] calldata txHashes) external pure returns (bytes32) {
        if (txHashes.length == 0) revert EmptyProof();
        if (tokenA == address(0) || tokenA >= tokenB) revert BadTokenOrder(tokenA, tokenB);
        for (uint256 i = 1; i < txHashes.length; ++i) {
            if (txHashes[i - 1] >= txHashes[i]) revert ProofNotSorted();
        }
        return keccak256(abi.encode(tokenA, tokenB, txHashes));
    }

    function setOperator(address newOperator) external onlyOwner {
        _setOperator(newOperator);
    }

    /// @notice Stops new records. Reading still works.
    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    function _setOperator(address newOperator) private {
        if (newOperator == address(0)) revert ZeroOperator();
        emit OperatorChanged(operator, newOperator);
        operator = newOperator;
    }
}
