// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

interface IPermit2Fork {
    function nonceBitmap(address owner, uint256 wordPosition) external view returns (uint256);

    function DOMAIN_SEPARATOR() external view returns (bytes32);
}
