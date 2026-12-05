// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

library FlashLoanExecutor {
    error InsufficientRepayment(uint256 available, uint256 required);

    function requiredFinalBalance(uint256 startingBalance, uint256 principal, uint256 premium, uint256 minimumProfit)
        internal
        pure
        returns (uint256)
    {
        return startingBalance + principal + premium + minimumProfit;
    }

    function verifyBeforeRepayment(
        uint256 startingBalance,
        uint256 currentBalance,
        uint256 principal,
        uint256 premium,
        uint256 minimumProfit
    ) internal pure {
        uint256 required = requiredFinalBalance(startingBalance, principal, premium, minimumProfit);

        if (currentBalance < required) {
            revert InsufficientRepayment(currentBalance, required);
        }
    }
}
