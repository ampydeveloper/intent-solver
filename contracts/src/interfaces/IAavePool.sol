// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

interface IAavePool {
    function flashLoanSimple(
        address receiverAddress,
        address asset,
        uint256 amount,
        bytes calldata params,
        uint16 referralCode
    ) external;

    function FLASHLOAN_PREMIUM_TOTAL() external view returns (uint128);
}

interface IAavePoolAddressesProvider {
    function getPool() external view returns (address);
}

interface IAaveFlashLoanCallback {
    function executeOperation(address asset, uint256 amount, uint256 premium, address initiator, bytes calldata params)
        external
        returns (bool);
}
