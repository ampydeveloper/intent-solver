// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

library ProfitGuard {
    error BalanceDecreased(uint256 beforeBalance, uint256 afterBalance);

    error InsufficientProfit(uint256 actualProfit, uint256 minimumProfit);

    error InsufficientOutput(uint256 actualOutput, uint256 minimumOutput);

    function balanceIncrease(uint256 beforeBalance, uint256 afterBalance) internal pure returns (uint256) {
        if (afterBalance < beforeBalance) {
            revert BalanceDecreased(beforeBalance, afterBalance);
        }

        return afterBalance - beforeBalance;
    }

    function verifyProfit(uint256 beforeBalance, uint256 afterBalance, uint256 minimumProfit)
        internal
        pure
        returns (uint256 profit)
    {
        profit = balanceIncrease(beforeBalance, afterBalance);

        if (profit < minimumProfit) {
            revert InsufficientProfit(profit, minimumProfit);
        }
    }

    function verifyOutput(uint256 actualOutput, uint256 minimumOutput) internal pure {
        if (actualOutput < minimumOutput) {
            revert InsufficientOutput(actualOutput, minimumOutput);
        }
    }
}
