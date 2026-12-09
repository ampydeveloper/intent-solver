// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

library StatefulAccounting {
    struct Ledger {
        uint256 initialCapital;
        uint256 successfulExecutions;
        uint256 failedExecutions;
        uint256 totalInput;
        uint256 totalOutput;
        uint256 totalGrossProfit;
        uint256 totalGrossLoss;
        bool initialized;
    }

    function initialize(Ledger storage self, uint256 capital) internal {
        require(!self.initialized, "Already initialized");

        self.initialCapital = capital;
        self.initialized = true;
    }

    function recordSuccess(
        Ledger storage self,
        uint256 input,
        uint256 output,
        uint256 balanceBefore,
        uint256 balanceAfter
    ) internal {
        require(self.initialized, "Not initialized");
        require(input > 0, "Zero input");
        require(balanceBefore >= input, "Insufficient capital");

        require(balanceBefore == expectedCapital(self), "Unexpected starting capital");

        require(balanceAfter == balanceBefore - input + output, "Capital accounting mismatch");

        self.successfulExecutions++;
        self.totalInput += input;
        self.totalOutput += output;

        if (output >= input) {
            self.totalGrossProfit += output - input;
        } else {
            self.totalGrossLoss += input - output;
        }

        require(balanceAfter == expectedCapital(self), "Cumulative accounting mismatch");
    }

    function recordFailure(Ledger storage self, uint256 balanceBefore, uint256 balanceAfter) internal {
        require(self.initialized, "Not initialized");

        require(balanceBefore == expectedCapital(self), "Unexpected starting capital");

        require(balanceAfter == balanceBefore, "Failed execution changed capital");

        self.failedExecutions++;
    }

    function expectedCapital(Ledger storage self) internal view returns (uint256) {
        require(self.initialized, "Not initialized");

        if (self.totalGrossProfit >= self.totalGrossLoss) {
            return self.initialCapital + (self.totalGrossProfit - self.totalGrossLoss);
        }

        return self.initialCapital - (self.totalGrossLoss - self.totalGrossProfit);
    }

    function totalExecutions(Ledger storage self) internal view returns (uint256) {
        return self.successfulExecutions + self.failedExecutions;
    }
}
