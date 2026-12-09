// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {MultiProtocolTypes} from "./MultiProtocolTypes.sol";

import {
    IHistoricalPool,
    IHistoricalUniswapFactory,
    IHistoricalSlipstreamFactory,
    IHistoricalAerodromeFactory,
    IHistoricalUniswapPool,
    IHistoricalSlipstreamPool,
    IHistoricalAerodromePool
} from "./ProtocolInterfaces.sol";

library HistoricalPoolVerifier {
    address internal constant UNI_FACTORY = 0x33128a8fC17869897dcE68Ed026d694621f6FDfD;

    address internal constant AERO_FACTORY = 0x420DD381b31aEf6683db6B902084cB0FFECe40Da;

    address internal constant SLIPSTREAM_INITIAL = 0x5e7BB104d84c7CB9B682AaC2F3d509f5F406809A;

    address internal constant SLIPSTREAM_SECOND = 0xaDe65c38CD4849aDBA595a4323a8C7DdfE89716a;

    address internal constant SLIPSTREAM_THIRD = 0xf8f2eB4940CFE7d13603DDDD87f123820Fc061Ef;

    function isSlipstreamFactory(address factory) internal pure returns (bool) {
        return factory == SLIPSTREAM_INITIAL || factory == SLIPSTREAM_SECOND || factory == SLIPSTREAM_THIRD;
    }

    function verify(MultiProtocolTypes.Hop memory hop) internal view {
        require(block.chainid == 8453, "Wrong chain");

        require(hop.pool.code.length > 0, "Invalid pool");

        require(hop.factory.code.length > 0, "Invalid factory");

        require(hop.tokenIn.code.length > 0 && hop.tokenOut.code.length > 0, "Invalid token");

        require(hop.tokenIn != hop.tokenOut, "Identical tokens");

        require(
            hop.expectedAmountIn > 0 && hop.expectedAmountOut > 0 && hop.minAmountOut > 0
                && hop.minAmountOut <= hop.expectedAmountOut,
            "Invalid amounts"
        );

        IHistoricalPool pool = IHistoricalPool(hop.pool);

        require(pool.factory() == hop.factory, "Pool factory mismatch");

        address token0 = pool.token0();
        address token1 = pool.token1();

        require(
            (token0 == hop.tokenIn && token1 == hop.tokenOut) || (token1 == hop.tokenIn && token0 == hop.tokenOut),
            "Pool token mismatch"
        );

        if (hop.protocol == MultiProtocolTypes.Protocol.UNISWAP_V3) {
            verifyUniswap(hop);
        } else if (hop.protocol == MultiProtocolTypes.Protocol.AERODROME) {
            verifyAerodrome(hop);
        } else if (hop.protocol == MultiProtocolTypes.Protocol.SLIPSTREAM) {
            verifySlipstream(hop);
        } else {
            revert("Unsupported protocol");
        }
    }

    function verifyUniswap(MultiProtocolTypes.Hop memory hop) private view {
        require(hop.factory == UNI_FACTORY, "Unapproved Uniswap factory");

        require(hop.fee == 100 || hop.fee == 500 || hop.fee == 3000 || hop.fee == 10000, "Unsupported fee tier");

        require(hop.tickSpacing == 0 && !hop.stable, "Unexpected Uniswap parameters");

        address registered = IHistoricalUniswapFactory(hop.factory).getPool(hop.tokenIn, hop.tokenOut, hop.fee);

        require(registered == hop.pool, "Uniswap pool mismatch");

        IHistoricalUniswapPool pool = IHistoricalUniswapPool(hop.pool);

        require(pool.fee() == hop.fee, "Uniswap fee mismatch");

        require(pool.liquidity() > 0, "Inactive Uniswap pool");
    }

    function verifySlipstream(MultiProtocolTypes.Hop memory hop) private view {
        require(isSlipstreamFactory(hop.factory), "Unapproved Slipstream factory");

        require(hop.tickSpacing > 0 && hop.tickSpacing <= 16383, "Invalid tick spacing");

        require(hop.fee == 0 && !hop.stable, "Unexpected Slipstream parameters");

        address registered =
            IHistoricalSlipstreamFactory(hop.factory).getPool(hop.tokenIn, hop.tokenOut, hop.tickSpacing);

        require(registered == hop.pool, "Slipstream pool mismatch");

        IHistoricalSlipstreamPool pool = IHistoricalSlipstreamPool(hop.pool);

        require(pool.tickSpacing() == hop.tickSpacing, "Tick spacing mismatch");

        require(pool.liquidity() > 0, "Inactive Slipstream pool");
    }

    function verifyAerodrome(MultiProtocolTypes.Hop memory hop) private view {
        require(hop.factory == AERO_FACTORY, "Unapproved Aerodrome factory");

        require(hop.fee == 0 && hop.tickSpacing == 0, "Unexpected Aerodrome parameters");

        address registered = IHistoricalAerodromeFactory(hop.factory).getPool(hop.tokenIn, hop.tokenOut, hop.stable);

        require(registered == hop.pool, "Aerodrome pool mismatch");

        IHistoricalAerodromePool pool = IHistoricalAerodromePool(hop.pool);

        require(pool.stable() == hop.stable, "Stable mode mismatch");

        (uint256 reserve0, uint256 reserve1,) = pool.getReserves();

        require(reserve0 > 0 && reserve1 > 0, "Inactive Aerodrome pool");
    }
}
