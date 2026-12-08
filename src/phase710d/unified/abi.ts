import { parseAbi } from "viem";

export const UNI_FACTORY_ABI = parseAbi([

    "function getPool(address tokenA,address tokenB,uint24 fee) view returns (address)"

]);

export const UNI_POOL_ABI = parseAbi([

    "function token0() view returns (address)",

    "function token1() view returns (address)",

    "function factory() view returns (address)",

    "function fee() view returns (uint24)",

    "function liquidity() view returns (uint128)",

    "function slot0() view returns (uint160,int24,uint16,uint16,uint16,uint8,bool)"

]);

export const AERO_FACTORY_ABI = parseAbi([

    "function getPool(address tokenA,address tokenB,bool stable) view returns (address)"

]);

export const AERO_POOL_ABI = parseAbi([

    "function token0() view returns (address)",

    "function token1() view returns (address)",

    "function factory() view returns (address)",

    "function stable() view returns (bool)",

    "function getReserves() view returns (uint256,uint256,uint256)"

]);

export const TOKEN_ABI = parseAbi([

    "function decimals() view returns (uint8)"

]);
