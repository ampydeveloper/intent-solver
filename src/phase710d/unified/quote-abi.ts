import { parseAbi } from "viem";

export const UNI_QUOTER_ABI = parseAbi([
    "function factory() view returns (address)",
    "function quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,uint24 fee,uint160 sqrtPriceLimitX96) params) returns (uint256 amountOut,uint160 sqrtPriceX96After,uint32 initializedTicksCrossed,uint256 gasEstimate)"
]);

export const AERO_QUOTE_ABI = parseAbi([
    "function getAmountOut(uint256 amountIn,address tokenIn) view returns (uint256)"
]);
