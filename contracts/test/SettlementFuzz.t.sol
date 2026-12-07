// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";

import {ProfitGuard} from "../src/ProfitGuard.sol";

import {FlashLoanExecutor} from "../src/FlashLoanExecutor.sol";

contract SettlementFuzzHarness {
    function verifyProfit(uint256 beforeBalance, uint256 afterBalance, uint256 minimumProfit)
        external
        pure
        returns (uint256)
    {
        return ProfitGuard.verifyProfit(beforeBalance, afterBalance, minimumProfit);
    }

    function requiredRepayment(uint256 startingBalance, uint256 principal, uint256 premium, uint256 minimumProfit)
        external
        pure
        returns (uint256)
    {
        return FlashLoanExecutor.requiredFinalBalance(startingBalance, principal, premium, minimumProfit);
    }
}

contract SettlementFuzzTest is Test {
    SettlementFuzzHarness internal harness;

    function setUp() public {
        harness = new SettlementFuzzHarness();
    }

    function testFuzzProfitPreservesCapital(uint128 startingBalance, uint128 generatedProfit, uint128 minimumProfit)
        public
    {
        vm.assume(generatedProfit >= minimumProfit);

        uint256 finalBalance = uint256(startingBalance) + uint256(generatedProfit);

        uint256 profit = harness.verifyProfit(startingBalance, finalBalance, minimumProfit);

        assertEq(profit, generatedProfit);

        assertGe(finalBalance, startingBalance);
    }

    function testFuzzRejectBalanceLoss(uint128 startingBalance, uint128 loss) public {
        uint256 initial = bound(uint256(startingBalance), 1, type(uint128).max);

        uint256 actualLoss = bound(uint256(loss), 1, initial);

        vm.expectRevert();

        harness.verifyProfit(initial, initial - actualLoss, 0);
    }

    function testFuzzRejectInsufficientProfit(uint128 startingBalance, uint128 generatedProfit, uint128 extraRequired)
        public
    {
        uint256 additional = bound(uint256(extraRequired), 1, type(uint128).max);

        uint256 minimum = uint256(generatedProfit) + additional;

        vm.expectRevert();

        harness.verifyProfit(startingBalance, uint256(startingBalance) + generatedProfit, minimum);
    }

    function testFuzzRepaymentAccounting(
        uint128 startingBalance,
        uint128 principal,
        uint128 premium,
        uint128 minimumProfit
    ) public {
        uint256 expected =
            uint256(startingBalance) + uint256(principal) + uint256(premium) + uint256(minimumProfit);

        uint256 actual = harness.requiredRepayment(startingBalance, principal, premium, minimumProfit);

        assertEq(actual, expected);

        assertGe(actual, uint256(principal) + uint256(premium));
    }

    function testFuzzProfitBoundary(uint128 startingBalance, uint128 minimumProfit) public {
        uint256 finalBalance = uint256(startingBalance) + minimumProfit;

        assertEq(harness.verifyProfit(startingBalance, finalBalance, minimumProfit), minimumProfit);
    }
}
