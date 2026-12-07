import { parseAbi } from "viem";

export const FACTORY_REGISTRY_ABI = parseAbi([

    "function poolFactories() view returns (address[])",

    "function isPoolFactoryApproved(address factory) view returns (bool)"

]);

export const CL_FACTORY_ABI = parseAbi([

    "function tickSpacings() view returns (int24[])",

    "function getPool(address tokenA,address tokenB,int24 tickSpacing) view returns (address)",

    "function allPoolsLength() view returns (uint256)"

]);

export const CL_POOL_ABI = parseAbi([

    "function token0() view returns (address)",

    "function token1() view returns (address)",

    "function tickSpacing() view returns (int24)",

    "function liquidity() view returns (uint128)",

    "function factory() view returns (address)"

]);

