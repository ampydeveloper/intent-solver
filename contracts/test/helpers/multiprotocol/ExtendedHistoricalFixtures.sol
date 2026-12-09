// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {MultiProtocolTypes as T} from "./MultiProtocolTypes.sol";

library ExtendedHistoricalFixtures {
    uint256 internal constant BLOCK_NUMBER = 66961043;
    bytes32 internal constant BLOCK_HASH = 0xa8287c9895da0cde05faa4855329c4d6414e5bbbfe633be7fd2c5b5829ebefa1;

    function aerodromeToSlipstream(uint256 deadline) internal pure returns (T.Plan memory plan) {
        plan.chainId = 8453;
        plan.blockNumber = BLOCK_NUMBER;
        plan.blockHash = BLOCK_HASH;
        plan.baseToken = address(bytes20(hex"833589fcd6edb6e08f4c7c32d4f71b54bda02913"));
        plan.amountIn = 1000000;
        plan.expectedAmountOut = 999379;
        plan.deadline = deadline;
        plan.hops = new T.Hop[](2);

        plan.hops[0] = T.Hop({
            protocol: T.Protocol.AERODROME,
            factory: address(bytes20(hex"420dd381b31aef6683db6b902084cb0ffece40da")),
            pool: address(bytes20(hex"3548029694fbb241d45fb24ba0cd9c9d4e745f16")),
            tokenIn: address(bytes20(hex"833589fcd6edb6e08f4c7c32d4f71b54bda02913")),
            tokenOut: address(bytes20(hex"4200000000000000000000000000000000000006")),
            fee: 0,
            tickSpacing: 0,
            stable: true,
            expectedAmountIn: 1000000,
            expectedAmountOut: 692336966203402,
            minAmountOut: 692336966203402
        });

        plan.hops[1] = T.Hop({
            protocol: T.Protocol.SLIPSTREAM,
            factory: address(bytes20(hex"f8f2eb4940cfe7d13603dddd87f123820fc061ef")),
            pool: address(bytes20(hex"3fe04a59ebd38cf06080a6f60a98d124eb59392a")),
            tokenIn: address(bytes20(hex"4200000000000000000000000000000000000006")),
            tokenOut: address(bytes20(hex"833589fcd6edb6e08f4c7c32d4f71b54bda02913")),
            fee: 0,
            tickSpacing: 50,
            stable: false,
            expectedAmountIn: 692336966203402,
            expectedAmountOut: 999379,
            minAmountOut: 999379
        });
    }

    function aerodromeToUniswap(uint256 deadline) internal pure returns (T.Plan memory plan) {
        plan.chainId = 8453;
        plan.blockNumber = BLOCK_NUMBER;
        plan.blockHash = BLOCK_HASH;
        plan.baseToken = address(bytes20(hex"833589fcd6edb6e08f4c7c32d4f71b54bda02913"));
        plan.amountIn = 1000000;
        plan.expectedAmountOut = 999384;
        plan.deadline = deadline;
        plan.hops = new T.Hop[](2);

        plan.hops[0] = T.Hop({
            protocol: T.Protocol.AERODROME,
            factory: address(bytes20(hex"420dd381b31aef6683db6b902084cb0ffece40da")),
            pool: address(bytes20(hex"3548029694fbb241d45fb24ba0cd9c9d4e745f16")),
            tokenIn: address(bytes20(hex"833589fcd6edb6e08f4c7c32d4f71b54bda02913")),
            tokenOut: address(bytes20(hex"4200000000000000000000000000000000000006")),
            fee: 0,
            tickSpacing: 0,
            stable: true,
            expectedAmountIn: 1000000,
            expectedAmountOut: 692336966203402,
            minAmountOut: 692336966203402
        });

        plan.hops[1] = T.Hop({
            protocol: T.Protocol.UNISWAP_V3,
            factory: address(bytes20(hex"33128a8fc17869897dce68ed026d694621f6fdfd")),
            pool: address(bytes20(hex"b4cb800910b228ed3d0834cf79d697127bbb00e5")),
            tokenIn: address(bytes20(hex"4200000000000000000000000000000000000006")),
            tokenOut: address(bytes20(hex"833589fcd6edb6e08f4c7c32d4f71b54bda02913")),
            fee: 100,
            tickSpacing: 0,
            stable: false,
            expectedAmountIn: 692336966203402,
            expectedAmountOut: 999384,
            minAmountOut: 999384
        });
    }

    function slipstreamToAerodrome(uint256 deadline) internal pure returns (T.Plan memory plan) {
        plan.chainId = 8453;
        plan.blockNumber = BLOCK_NUMBER;
        plan.blockHash = BLOCK_HASH;
        plan.baseToken = address(bytes20(hex"833589fcd6edb6e08f4c7c32d4f71b54bda02913"));
        plan.amountIn = 1000000;
        plan.expectedAmountOut = 999187;
        plan.deadline = deadline;
        plan.hops = new T.Hop[](2);

        plan.hops[0] = T.Hop({
            protocol: T.Protocol.SLIPSTREAM,
            factory: address(bytes20(hex"ade65c38cd4849adba595a4323a8c7ddfe89716a")),
            pool: address(bytes20(hex"c758d81b9b81a6fcdad075bd471874a2c46b54e0")),
            tokenIn: address(bytes20(hex"833589fcd6edb6e08f4c7c32d4f71b54bda02913")),
            tokenOut: address(bytes20(hex"4200000000000000000000000000000000000006")),
            fee: 0,
            tickSpacing: 50,
            stable: false,
            expectedAmountIn: 1000000,
            expectedAmountOut: 692793639688004,
            minAmountOut: 692793639688004
        });

        plan.hops[1] = T.Hop({
            protocol: T.Protocol.AERODROME,
            factory: address(bytes20(hex"420dd381b31aef6683db6b902084cb0ffece40da")),
            pool: address(bytes20(hex"3548029694fbb241d45fb24ba0cd9c9d4e745f16")),
            tokenIn: address(bytes20(hex"4200000000000000000000000000000000000006")),
            tokenOut: address(bytes20(hex"833589fcd6edb6e08f4c7c32d4f71b54bda02913")),
            fee: 0,
            tickSpacing: 0,
            stable: true,
            expectedAmountIn: 692793639688004,
            expectedAmountOut: 999187,
            minAmountOut: 999187
        });
    }

    function slipstreamUniswapAerodrome(uint256 deadline) internal pure returns (T.Plan memory plan) {
        plan.chainId = 8453;
        plan.blockNumber = BLOCK_NUMBER;
        plan.blockHash = BLOCK_HASH;
        plan.baseToken = address(bytes20(hex"833589fcd6edb6e08f4c7c32d4f71b54bda02913"));
        plan.amountIn = 1000000;
        plan.expectedAmountOut = 995013;
        plan.deadline = deadline;
        plan.hops = new T.Hop[](3);

        plan.hops[0] = T.Hop({
            protocol: T.Protocol.SLIPSTREAM,
            factory: address(bytes20(hex"5e7bb104d84c7cb9b682aac2f3d509f5f406809a")),
            pool: address(bytes20(hex"ccd9cc53b63662088c738b8bc06e9078fb8d9ad4")),
            tokenIn: address(bytes20(hex"833589fcd6edb6e08f4c7c32d4f71b54bda02913")),
            tokenOut: address(bytes20(hex"940181a94a35a4569e4529a3cdfb74e38fd98631")),
            fee: 0,
            tickSpacing: 200,
            stable: false,
            expectedAmountIn: 1000000,
            expectedAmountOut: 3060036208437926591,
            minAmountOut: 3060036208437926591
        });

        plan.hops[1] = T.Hop({
            protocol: T.Protocol.UNISWAP_V3,
            factory: address(bytes20(hex"33128a8fc17869897dce68ed026d694621f6fdfd")),
            pool: address(bytes20(hex"3d5d143381916280ff91407febeb52f2b60f33cf")),
            tokenIn: address(bytes20(hex"940181a94a35a4569e4529a3cdfb74e38fd98631")),
            tokenOut: address(bytes20(hex"4200000000000000000000000000000000000006")),
            fee: 3000,
            tickSpacing: 0,
            stable: false,
            expectedAmountIn: 3060036208437926591,
            expectedAmountOut: 689898700869744,
            minAmountOut: 689898700869744
        });

        plan.hops[2] = T.Hop({
            protocol: T.Protocol.AERODROME,
            factory: address(bytes20(hex"420dd381b31aef6683db6b902084cb0ffece40da")),
            pool: address(bytes20(hex"3548029694fbb241d45fb24ba0cd9c9d4e745f16")),
            tokenIn: address(bytes20(hex"4200000000000000000000000000000000000006")),
            tokenOut: address(bytes20(hex"833589fcd6edb6e08f4c7c32d4f71b54bda02913")),
            fee: 0,
            tickSpacing: 0,
            stable: true,
            expectedAmountIn: 689898700869744,
            expectedAmountOut: 995013,
            minAmountOut: 995013
        });
    }

    function uniswapToAerodrome(uint256 deadline) internal pure returns (T.Plan memory plan) {
        plan.chainId = 8453;
        plan.blockNumber = BLOCK_NUMBER;
        plan.blockHash = BLOCK_HASH;
        plan.baseToken = address(bytes20(hex"833589fcd6edb6e08f4c7c32d4f71b54bda02913"));
        plan.amountIn = 1000000;
        plan.expectedAmountOut = 998939;
        plan.deadline = deadline;
        plan.hops = new T.Hop[](2);

        plan.hops[0] = T.Hop({
            protocol: T.Protocol.UNISWAP_V3,
            factory: address(bytes20(hex"33128a8fc17869897dce68ed026d694621f6fdfd")),
            pool: address(bytes20(hex"b4cb800910b228ed3d0834cf79d697127bbb00e5")),
            tokenIn: address(bytes20(hex"833589fcd6edb6e08f4c7c32d4f71b54bda02913")),
            tokenOut: address(bytes20(hex"4200000000000000000000000000000000000006")),
            fee: 100,
            tickSpacing: 0,
            stable: false,
            expectedAmountIn: 1000000,
            expectedAmountOut: 692621728741074,
            minAmountOut: 692621728741074
        });

        plan.hops[1] = T.Hop({
            protocol: T.Protocol.AERODROME,
            factory: address(bytes20(hex"420dd381b31aef6683db6b902084cb0ffece40da")),
            pool: address(bytes20(hex"3548029694fbb241d45fb24ba0cd9c9d4e745f16")),
            tokenIn: address(bytes20(hex"4200000000000000000000000000000000000006")),
            tokenOut: address(bytes20(hex"833589fcd6edb6e08f4c7c32d4f71b54bda02913")),
            fee: 0,
            tickSpacing: 0,
            stable: true,
            expectedAmountIn: 692621728741074,
            expectedAmountOut: 998939,
            minAmountOut: 998939
        });
    }

    function uniswapAerodromeSlipstream(uint256 deadline) internal pure returns (T.Plan memory plan) {
        plan.chainId = 8453;
        plan.blockNumber = BLOCK_NUMBER;
        plan.blockHash = BLOCK_HASH;
        plan.baseToken = address(bytes20(hex"833589fcd6edb6e08f4c7c32d4f71b54bda02913"));
        plan.amountIn = 1000000;
        plan.expectedAmountOut = 999266;
        plan.deadline = deadline;
        plan.hops = new T.Hop[](3);

        plan.hops[0] = T.Hop({
            protocol: T.Protocol.UNISWAP_V3,
            factory: address(bytes20(hex"33128a8fc17869897dce68ed026d694621f6fdfd")),
            pool: address(bytes20(hex"e5b5f522e98b5a2baae212d4da66b865b781db97")),
            tokenIn: address(bytes20(hex"833589fcd6edb6e08f4c7c32d4f71b54bda02913")),
            tokenOut: address(bytes20(hex"940181a94a35a4569e4529a3cdfb74e38fd98631")),
            fee: 500,
            tickSpacing: 0,
            stable: false,
            expectedAmountIn: 1000000,
            expectedAmountOut: 3070039755543836301,
            minAmountOut: 3070039755543836301
        });

        plan.hops[1] = T.Hop({
            protocol: T.Protocol.AERODROME,
            factory: address(bytes20(hex"420dd381b31aef6683db6b902084cb0ffece40da")),
            pool: address(bytes20(hex"7f670f78b17dec44d5ef68a48740b6f8849cc2e6")),
            tokenIn: address(bytes20(hex"940181a94a35a4569e4529a3cdfb74e38fd98631")),
            tokenOut: address(bytes20(hex"4200000000000000000000000000000000000006")),
            fee: 0,
            tickSpacing: 0,
            stable: false,
            expectedAmountIn: 3070039755543836301,
            expectedAmountOut: 692258144579222,
            minAmountOut: 692258144579222
        });

        plan.hops[2] = T.Hop({
            protocol: T.Protocol.SLIPSTREAM,
            factory: address(bytes20(hex"f8f2eb4940cfe7d13603dddd87f123820fc061ef")),
            pool: address(bytes20(hex"3fe04a59ebd38cf06080a6f60a98d124eb59392a")),
            tokenIn: address(bytes20(hex"4200000000000000000000000000000000000006")),
            tokenOut: address(bytes20(hex"833589fcd6edb6e08f4c7c32d4f71b54bda02913")),
            fee: 0,
            tickSpacing: 50,
            stable: false,
            expectedAmountIn: 692258144579222,
            expectedAmountOut: 999266,
            minAmountOut: 999266
        });
    }

    function uniswapToSlipstream(uint256 deadline) internal pure returns (T.Plan memory plan) {
        plan.chainId = 8453;
        plan.blockNumber = BLOCK_NUMBER;
        plan.blockHash = BLOCK_HASH;
        plan.baseToken = address(bytes20(hex"833589fcd6edb6e08f4c7c32d4f71b54bda02913"));
        plan.amountIn = 1000000;
        plan.expectedAmountOut = 999790;
        plan.deadline = deadline;
        plan.hops = new T.Hop[](2);

        plan.hops[0] = T.Hop({
            protocol: T.Protocol.UNISWAP_V3,
            factory: address(bytes20(hex"33128a8fc17869897dce68ed026d694621f6fdfd")),
            pool: address(bytes20(hex"b4cb800910b228ed3d0834cf79d697127bbb00e5")),
            tokenIn: address(bytes20(hex"833589fcd6edb6e08f4c7c32d4f71b54bda02913")),
            tokenOut: address(bytes20(hex"4200000000000000000000000000000000000006")),
            fee: 100,
            tickSpacing: 0,
            stable: false,
            expectedAmountIn: 1000000,
            expectedAmountOut: 692621728741074,
            minAmountOut: 692621728741074
        });

        plan.hops[1] = T.Hop({
            protocol: T.Protocol.SLIPSTREAM,
            factory: address(bytes20(hex"f8f2eb4940cfe7d13603dddd87f123820fc061ef")),
            pool: address(bytes20(hex"3fe04a59ebd38cf06080a6f60a98d124eb59392a")),
            tokenIn: address(bytes20(hex"4200000000000000000000000000000000000006")),
            tokenOut: address(bytes20(hex"833589fcd6edb6e08f4c7c32d4f71b54bda02913")),
            fee: 0,
            tickSpacing: 50,
            stable: false,
            expectedAmountIn: 692621728741074,
            expectedAmountOut: 999790,
            minAmountOut: 999790
        });
    }
}
