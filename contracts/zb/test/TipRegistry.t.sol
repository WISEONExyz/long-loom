// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {TipRegistry} from "../TipRegistry.sol";

/// The few Foundry cheats these tests need, so there's no extra library to install
interface Vm {
    function prank(address) external;
    function chainId(uint256) external;
    function assume(bool) external pure;
    function expectRevert() external;
    function expectRevert(bytes calldata) external;
    function expectEmit(bool, bool, bool, bool, address) external;
}

contract TipRegistryTest {
    Vm constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    address constant OWNER = address(0xA11CE);
    address constant OPERATOR = address(0x0B0B);
    address constant STRANGER = address(0xBAD);
    // Made-up tokens, lowest address first
    address constant A = address(0x1111);
    address constant B = address(0x2222);
    address constant C = address(0x3333);
    bytes32 constant PROOF = keccak256("proof");
    TipRegistry reg;

    event TipRecorded(bytes32 indexed tipId, address indexed tokenA, address indexed tokenB, bytes32 proofHash);
    event BatchRecorded(uint256 count);
    event OperatorChanged(address indexed previous, address indexed current);

    function setUp() public {
        reg = new TipRegistry(OWNER, OPERATOR);
    }

    function tip(uint256 id, address a, address b) internal pure returns (TipRegistry.Tip memory) {
        return TipRegistry.Tip(bytes32(id), a, b, PROOF);
    }

    function one(TipRegistry.Tip memory t) internal pure returns (TipRegistry.Tip[] memory list) {
        list = new TipRegistry.Tip[](1);
        list[0] = t;
    }

    function record(TipRegistry.Tip[] memory list) internal {
        vm.prank(OPERATOR);
        reg.recordBatch(list);
    }

    function refuse(TipRegistry.Tip[] memory list, bytes memory why) internal {
        uint256 before = reg.tipCount();
        vm.expectRevert(why);
        record(list);
        require(reg.tipCount() == before, "count changed");
    }

    function test_records_and_reads_in_either_order() public {
        vm.expectEmit(true, true, true, true, address(reg));
        emit TipRecorded(bytes32(uint256(1)), A, B, PROOF);
        vm.expectEmit(true, true, true, true, address(reg));
        emit BatchRecorded(1);
        record(one(tip(1, A, B)));

        require(reg.tipCount() == 1, "count");
        TipRegistry.Tip memory byId = reg.getTip(bytes32(uint256(1)));
        require(byId.tokenA == A && byId.tokenB == B && byId.proofHash == PROOF, "by id");
        require(reg.getLink(A, B).tipId == byId.tipId && reg.getLink(B, A).tipId == byId.tipId, "either order");
    }

    function test_unknown_reads_are_zero() public view {
        require(reg.getLink(A, B).tipId == 0 && reg.getTip(bytes32(uint256(9))).tokenA == address(0), "not zero");
    }

    function test_one_token_can_have_many_links() public {
        TipRegistry.Tip[] memory list = new TipRegistry.Tip[](3);
        (list[0], list[1], list[2]) = (tip(1, A, B), tip(2, A, C), tip(3, B, C));
        record(list);
        require(reg.tipCount() == 3 && reg.getLink(C, A).tipId == bytes32(uint256(2)), "links");
    }

    function test_only_the_operator_records() public {
        address[2] memory others = [STRANGER, OWNER];
        for (uint256 i = 0; i < 2; ++i) {
            vm.expectRevert(abi.encodeWithSelector(TipRegistry.NotOperator.selector, others[i]));
            vm.prank(others[i]);
            reg.recordBatch(one(tip(1, A, B)));
        }
    }

    function test_one_record_per_pair() public {
        record(one(tip(1, A, B)));
        refuse(one(tip(2, A, B)), abi.encodeWithSelector(TipRegistry.PairAlreadyRecorded.selector, A, B));
        refuse(one(tip(2, B, A)), abi.encodeWithSelector(TipRegistry.BadTokenOrder.selector, B, A));
        require(reg.getLink(A, B).tipId == bytes32(uint256(1)), "first one stays");
    }

    function test_tip_id_is_used_once() public {
        record(one(tip(1, A, B)));
        refuse(one(tip(1, A, C)), abi.encodeWithSelector(TipRegistry.TipIdUsed.selector, bytes32(uint256(1))));
    }

    function test_a_bad_record_cancels_the_whole_batch() public {
        TipRegistry.Tip[] memory list = new TipRegistry.Tip[](2);
        (list[0], list[1]) = (tip(1, A, B), tip(2, A, B));
        refuse(list, abi.encodeWithSelector(TipRegistry.PairAlreadyRecorded.selector, A, B));
        list[1] = tip(1, A, C);
        refuse(list, abi.encodeWithSelector(TipRegistry.TipIdUsed.selector, bytes32(uint256(1))));
        require(reg.getLink(A, B).tipId == 0, "nothing kept");
    }

    function test_refuses_empty_fields() public {
        refuse(one(tip(0, A, B)), abi.encodeWithSelector(TipRegistry.EmptyTipId.selector));
        TipRegistry.Tip memory t = tip(1, A, B);
        t.proofHash = 0;
        refuse(one(t), abi.encodeWithSelector(TipRegistry.EmptyProof.selector));
        refuse(one(tip(1, address(0), B)), abi.encodeWithSelector(TipRegistry.BadTokenOrder.selector, address(0), B));
        refuse(one(tip(1, A, A)), abi.encodeWithSelector(TipRegistry.BadTokenOrder.selector, A, A));
    }

    function test_batch_size_limits() public {
        refuse(new TipRegistry.Tip[](0), abi.encodeWithSelector(TipRegistry.BadBatchSize.selector, 0));
        refuse(many(51), abi.encodeWithSelector(TipRegistry.BadBatchSize.selector, 51));
        uint256 gas = gasleft();
        record(many(50));
        require(reg.tipCount() == 50, "50 fit");
        require(gas - gasleft() < 10_000_000, "a full batch should fit easily in a block");
    }

    function many(uint256 n) internal pure returns (TipRegistry.Tip[] memory list) {
        list = new TipRegistry.Tip[](n);
        for (uint256 i = 0; i < n; ++i) list[i] = tip(i + 1, A, address(uint160(0x9000 + i)));
    }

    function test_pause_stops_records_but_not_reads() public {
        record(one(tip(1, A, B)));
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, OPERATOR));
        vm.prank(OPERATOR);
        reg.pause();
        vm.prank(OWNER);
        reg.pause();
        refuse(one(tip(2, A, C)), abi.encodeWithSelector(Pausable.EnforcedPause.selector));
        require(reg.getLink(A, B).tipId != 0, "still readable");
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, STRANGER));
        vm.prank(STRANGER);
        reg.unpause();
        vm.prank(OWNER);
        reg.unpause();
        record(one(tip(2, A, C)));
    }

    function test_owner_replaces_a_leaked_operator() public {
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, OPERATOR));
        vm.prank(OPERATOR);
        reg.setOperator(STRANGER);

        vm.expectEmit(true, true, true, true, address(reg));
        emit OperatorChanged(OPERATOR, C);
        vm.prank(OWNER);
        reg.setOperator(C);
        refuse(one(tip(1, A, B)), abi.encodeWithSelector(TipRegistry.NotOperator.selector, OPERATOR));
        vm.prank(C);
        reg.recordBatch(one(tip(1, A, B)));

        vm.expectRevert(abi.encodeWithSelector(TipRegistry.ZeroOperator.selector));
        vm.prank(OWNER);
        reg.setOperator(address(0));
    }

    function test_new_owner_must_accept() public {
        vm.prank(OWNER);
        reg.transferOwnership(C);
        require(reg.owner() == OWNER, "too early");
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, STRANGER));
        vm.prank(STRANGER);
        reg.acceptOwnership();
        vm.prank(C);
        reg.acceptOwnership();
        require(reg.owner() == C, "accepted");
    }

    function test_deploys_on_testnet_only() public {
        vm.chainId(97);
        new TipRegistry(OWNER, OPERATOR);
        uint256[2] memory wrong = [uint256(56), 1];
        for (uint256 i = 0; i < 2; ++i) {
            vm.chainId(wrong[i]);
            vm.expectRevert(abi.encodeWithSelector(TipRegistry.WrongChain.selector, wrong[i]));
            new TipRegistry(OWNER, OPERATOR);
        }
    }

    function test_takes_no_money() public {
        (bool ok,) = address(reg).call{value: 1}("");
        require(!ok && address(reg).balance == 0, "took money");
    }

    function test_proof_hash() public {
        bytes32[] memory h = new bytes32[](2);
        (h[0], h[1]) = (bytes32(uint256(1)), bytes32(uint256(2)));
        bytes32 hash = reg.proofHashOf(A, B, h);
        require(hash == keccak256(abi.encode(A, B, h)) && hash != reg.proofHashOf(A, C, h), "hash");
        (h[0], h[1]) = (h[1], h[0]);
        vm.expectRevert(abi.encodeWithSelector(TipRegistry.ProofNotSorted.selector));
        reg.proofHashOf(A, B, h);
        h[1] = h[0]; // a repeat
        vm.expectRevert(abi.encodeWithSelector(TipRegistry.ProofNotSorted.selector));
        reg.proofHashOf(A, B, h);
        vm.expectRevert(abi.encodeWithSelector(TipRegistry.EmptyProof.selector));
        reg.proofHashOf(A, B, new bytes32[](0));
    }

    function testFuzz_a_pair_is_recorded_once(address x, address y, bytes32 id1, bytes32 id2, bytes32 proof) public {
        vm.assume(x != y && x != address(0) && y != address(0) && id1 != 0 && id2 != 0 && id1 != id2 && proof != 0);
        (address a, address b) = x < y ? (x, y) : (y, x);
        record(one(TipRegistry.Tip(id1, a, b, proof)));
        refuse(one(TipRegistry.Tip(id2, a, b, proof)), abi.encodeWithSelector(TipRegistry.PairAlreadyRecorded.selector, a, b));
        require(reg.getLink(x, y).tipId == id1 && reg.getLink(y, x).tipId == id1, "read back");
    }

    function testFuzz_strangers_cannot_record(address who) public {
        vm.assume(who != OPERATOR);
        vm.expectRevert(abi.encodeWithSelector(TipRegistry.NotOperator.selector, who));
        vm.prank(who);
        reg.recordBatch(one(tip(1, A, B)));
    }
}
