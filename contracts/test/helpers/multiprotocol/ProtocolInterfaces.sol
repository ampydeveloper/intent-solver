// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

interface IHistoricalPool {
    function factory() external view returns (address);
    function token0() external view returns (address);
    function token1() external view returns (address);
}

interface IHistoricalUniswapFactory {
    function getPool(address tokenA, address tokenB, uint24 fee) external view returns (address);
}

interface IHistoricalSlipstreamFactory {
    function getPool(address tokenA, address tokenB, int24 tickSpacing) external view returns (address);
}

interface IHistoricalAerodromeFactory {
    function getPool(address tokenA, address tokenB, bool stable) external view returns (address);
}

interface IHistoricalUniswapPool is IHistoricalPool {
    function fee() external view returns (uint24);
    function liquidity() external view returns (uint128);
}

interface IHistoricalSlipstreamPool is IHistoricalPool {
    function tickSpacing() external view returns (int24);
    function fee() external view returns (uint24);
    function liquidity() external view returns (uint128);
}

interface IHistoricalAerodromePool is IHistoricalPool {
    function stable() external view returns (bool);

    function getReserves() external view returns (uint256 reserve0, uint256 reserve1, uint256 blockTimestampLast);
}
