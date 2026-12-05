// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";

import {ProfitGuard} from "../src/ProfitGuard.sol";

import {FlashLoanExecutor} from "../src/FlashLoanExecutor.sol";

contract ProfitGuardTest is Test {
    function testPositiveProfit() public pure {
        uint256 profit = ProfitGuard.verifyProfit(100e6, 120e6, 10e6);

        assertEq(profit, 20e6);
    }

    function testRejectInsufficientProfit() public {
        vm.expectRevert(abi.encodeWithSelector(ProfitGuard.InsufficientProfit.selector, 5e6, 10e6));

        this.checkProfit(100e6, 105e6, 10e6);
    }

    function testRejectBalanceLoss() public {
        vm.expectRevert(abi.encodeWithSelector(ProfitGuard.BalanceDecreased.selector, 100e6, 90e6));

        this.checkProfit(100e6, 90e6, 0);
    }

    function testFlashLoanAccounting() public pure {
        uint256 required = FlashLoanExecutor.requiredFinalBalance(100e6, 10000e6, 5e6, 10e6);

        assertEq(required, 10115e6);
    }

    function testRejectSubsidizedRepayment() public {
        vm.expectRevert(abi.encodeWithSelector(FlashLoanExecutor.InsufficientRepayment.selector, 10005e6, 10115e6));

        this.checkRepayment();
    }

    function checkProfit(uint256 beforeBalance, uint256 afterBalance, uint256 minimumProfit)
        external
        pure
        returns (uint256)
    {
        return ProfitGuard.verifyProfit(beforeBalance, afterBalance, minimumProfit);
    }

    function checkRepayment() external pure {
        FlashLoanExecutor.verifyBeforeRepayment(100e6, 10005e6, 10000e6, 5e6, 10e6);
    }
}
