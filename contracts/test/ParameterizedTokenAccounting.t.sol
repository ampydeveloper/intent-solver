// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";

import {BoundaryTestToken} from "./mocks/BoundaryTestToken.sol";

contract ParameterizedTokenAccountingTest is Test {
    BoundaryTestToken internal token;

    address internal owner;
    address internal spender;
    address internal recipient;

    uint256 internal constant CAPITAL = 100 ether;

    function setUp() public {
        token = new BoundaryTestToken("Boundary Test Token", "BTT");

        owner = makeAddr("owner");
        spender = makeAddr("spender");
        recipient = makeAddr("recipient");

        token.mint(owner, CAPITAL);
    }

    function testInitialBalances() public view {
        assertEq(token.balanceOf(owner), CAPITAL);
        assertEq(token.balanceOf(recipient), 0);
        assertEq(token.allowance(owner, spender), 0);
    }

    function testFuzzExactAllowance(uint256 rawAmount) public {
        uint256 amount = bound(rawAmount, 1, CAPITAL);

        vm.prank(owner);
        token.approve(spender, amount);

        vm.prank(spender);
        token.transferFrom(owner, recipient, amount);

        assertEq(token.balanceOf(owner), CAPITAL - amount);

        assertEq(token.balanceOf(recipient), amount);

        assertEq(token.allowance(owner, spender), 0);

        assertEq(token.totalSupply(), CAPITAL);
    }

    function testFuzzPartialAllowanceAccounting(uint256 rawApproval, uint256 rawTransfer) public {
        uint256 approval = bound(rawApproval, 1, CAPITAL);

        uint256 amount = bound(rawTransfer, 0, approval);

        vm.prank(owner);
        token.approve(spender, approval);

        vm.prank(spender);
        token.transferFrom(owner, recipient, amount);

        assertEq(token.allowance(owner, spender), approval - amount);

        assertEq(token.balanceOf(owner), CAPITAL - amount);

        assertEq(token.balanceOf(recipient), amount);
    }

    function testFuzzAllowanceCleanup(uint256 rawAmount) public {
        uint256 amount = bound(rawAmount, 1, CAPITAL);

        vm.startPrank(owner);

        token.approve(spender, amount);

        assertEq(token.allowance(owner, spender), amount);

        token.approve(spender, 0);

        vm.stopPrank();

        assertEq(token.allowance(owner, spender), 0);

        assertEq(token.balanceOf(owner), CAPITAL);
    }

    function testFuzzRejectedTransferPreservesState(uint256 rawApproval) public {
        uint256 approval = bound(rawApproval, 0, CAPITAL - 1);

        vm.prank(owner);
        token.approve(spender, approval);

        vm.expectRevert(
            abi.encodeWithSignature(
                "ERC20InsufficientAllowance(address,uint256,uint256)", spender, approval, approval + 1
            )
        );

        vm.prank(spender);
        token.transferFrom(owner, recipient, approval + 1);

        assertEq(token.balanceOf(owner), CAPITAL);

        assertEq(token.balanceOf(recipient), 0);

        assertEq(token.allowance(owner, spender), approval);

        assertEq(token.totalSupply(), CAPITAL);
    }

    function testZeroAllowance() public {
        vm.prank(owner);
        token.approve(spender, 0);

        assertEq(token.allowance(owner, spender), 0);
    }

    function testMaximumAllowanceCleanup() public {
        vm.startPrank(owner);

        token.approve(spender, type(uint256).max);

        assertEq(token.allowance(owner, spender), type(uint256).max);

        token.approve(spender, 0);

        vm.stopPrank();

        assertEq(token.allowance(owner, spender), 0);
    }
}
