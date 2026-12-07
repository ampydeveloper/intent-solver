import { parseAbi } from "viem";

export const CL_QUOTER_ABI = parseAbi([

    "function factory() view returns (address)",

    "function quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,int24 tickSpacing,uint160 sqrtPriceLimitX96) params) returns (uint256 amountOut,uint160 sqrtPriceX96After,uint32 initializedTicksCrossed,uint256 gasEstimate)"

]);
