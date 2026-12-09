// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";

import {StatefulAccounting} from "./StatefulAccounting.sol";

contract StatefulAccountingHandler is Test {
    using StatefulAccounting for StatefulAccounting.Ledger;

    StatefulAccounting.Ledger internal ledger;

    uint256 public constant INITIAL_CAPITAL = 100_000000;

    uint256 public capital;

    uint256 public successfulCalls;
    uint256 public failedCalls;
    uint256 public profitableCalls;
    uint256 public lossMakingCalls;
    uint256 public breakEvenCalls;
    uint256 public skippedCalls;

    constructor() {
        capital = INITIAL_CAPITAL;
        ledger.initialize(capital);
    }

    function simulateProfit(uint256 rawInput, uint256 rawProfit) external {
        if (capital == 0) {
            skippedCalls++;
            return;
        }

        uint256 input = bound(rawInput, 1, capital);

        uint256 profit = bound(rawProfit, 1, 1_000000);

        uint256 output = input + profit;

        recordSuccess(input, output);

        profitableCalls++;
    }

    function simulateLoss(uint256 rawInput, uint256 rawLoss) external {
        if (capital == 0) {
            skippedCalls++;
            return;
        }

        uint256 input = bound(rawInput, 1, capital);

        uint256 loss = bound(rawLoss, 1, input);

        uint256 output = input - loss;

        recordSuccess(input, output);

        lossMakingCalls++;
    }

    function simulateBreakEven(uint256 rawInput) external {
        if (capital == 0) {
            skippedCalls++;
            return;
        }

        uint256 input = bound(rawInput, 1, capital);

        recordSuccess(input, input);

        breakEvenCalls++;
    }

    function simulateRejectedExecution() external {
        uint256 beforeBalance = capital;

        ledger.recordFailure(beforeBalance, capital);

        failedCalls++;
    }

    function recordSuccess(uint256 input, uint256 output) internal {
        uint256 beforeBalance = capital;

        capital = beforeBalance - input + output;

        ledger.recordSuccess(input, output, beforeBalance, capital);

        successfulCalls++;
    }

    function expectedCapital() external view returns (uint256) {
        return ledger.expectedCapital();
    }

    function totalExecutions() external view returns (uint256) {
        return ledger.totalExecutions();
    }

    function totalInput() external view returns (uint256) {
        return ledger.totalInput;
    }

    function totalOutput() external view returns (uint256) {
        return ledger.totalOutput;
    }

    function grossProfit() external view returns (uint256) {
        return ledger.totalGrossProfit;
    }

    function grossLoss() external view returns (uint256) {
        return ledger.totalGrossLoss;
    }

    function ledgerSuccesses() external view returns (uint256) {
        return ledger.successfulExecutions;
    }

    function ledgerFailures() external view returns (uint256) {
        return ledger.failedExecutions;
    }
}
