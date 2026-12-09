// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";

import {MultiProtocolTypes} from "./helpers/multiprotocol/MultiProtocolTypes.sol";

import {HistoricalPoolVerifier} from "./helpers/multiprotocol/HistoricalPoolVerifier.sol";

contract HistoricalPoolVerifierHarness {
    function verify(MultiProtocolTypes.Hop calldata hop) external view {
        HistoricalPoolVerifier.verify(hop);
    }
}

contract HistoricalPoolVerifierTest is Test {
    address constant USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;

    address constant WETH = 0x4200000000000000000000000000000000000006;

    address constant INITIAL = 0x5e7BB104d84c7CB9B682AaC2F3d509f5F406809A;

    address constant SECOND = 0xaDe65c38CD4849aDBA595a4323a8C7DdfE89716a;

    address constant THIRD = 0xf8f2eB4940CFE7d13603DDDD87f123820Fc061Ef;

    address constant UNI_FACTORY = 0x33128a8fC17869897dcE68Ed026d694621f6FDfD;

    address constant AERO_FACTORY = 0x420DD381b31aEf6683db6B902084cB0FFECe40Da;

    address constant INITIAL_POOL = 0xb2cc224c1c9feE385f8ad6a55b4d94E92359DC59;

    address constant SECOND_POOL = 0xc758d81B9b81A6FCDAd075bD471874A2c46B54e0;

    address constant THIRD_POOL = 0x3FE04A59Ebd38cF06080a6F60a98D124eb59392A;

    address constant UNI_POOL = 0xb4CB800910B228ED3d0834cF79D697127BBB00e5;

    address constant AERO_POOL = 0x3548029694fbB241D45FB24Ba0cd9c9d4E745f16;

    HistoricalPoolVerifierHarness verifier;

    function setUp() public {
        require(
            keccak256(bytes(vm.envString("EXECUTION_MODE"))) == keccak256(bytes("simulation")), "Simulation required"
        );

        require(!vm.envBool("ENABLE_AUTO_EXECUTION"), "Auto execution disabled");

        require(!vm.envBool("ENABLE_FLASH_LOANS"), "Flash loans disabled");

        vm.createSelectFork(vm.envString("BASE_RPC_URL"), 66961043);

        assertEq(block.chainid, 8453);
        assertEq(block.number, 66961043);

        verifier = new HistoricalPoolVerifierHarness();
    }

    function slipstreamHop(address factory, address pool, int24 spacing)
        internal
        pure
        returns (MultiProtocolTypes.Hop memory hop)
    {
        hop.protocol = MultiProtocolTypes.Protocol.SLIPSTREAM;

        hop.factory = factory;
        hop.pool = pool;

        hop.tokenIn = USDC;
        hop.tokenOut = WETH;

        hop.tickSpacing = spacing;

        hop.expectedAmountIn = 1_000000;
        hop.expectedAmountOut = 692793639688004;
        hop.minAmountOut = 690000000000000;
    }

    function uniswapHop() internal pure returns (MultiProtocolTypes.Hop memory hop) {
        hop.protocol = MultiProtocolTypes.Protocol.UNISWAP_V3;

        hop.factory = UNI_FACTORY;
        hop.pool = UNI_POOL;

        hop.tokenIn = WETH;
        hop.tokenOut = USDC;

        hop.fee = 100;

        hop.expectedAmountIn = 692793639688004;
        hop.expectedAmountOut = 1000044;
        hop.minAmountOut = 995000;
    }

    function testInitialSlipstream() public view {
        verifier.verify(slipstreamHop(INITIAL, INITIAL_POOL, 100));
    }

    function testSecondSlipstream() public view {
        verifier.verify(slipstreamHop(SECOND, SECOND_POOL, 50));
    }

    function testThirdSlipstream() public view {
        verifier.verify(slipstreamHop(THIRD, THIRD_POOL, 50));
    }

    function testUniswapPool() public view {
        verifier.verify(uniswapHop());
    }

    function testAerodromeStablePool() public view {
        MultiProtocolTypes.Hop memory hop;

        hop.protocol = MultiProtocolTypes.Protocol.AERODROME;

        hop.factory = AERO_FACTORY;
        hop.pool = AERO_POOL;

        hop.tokenIn = WETH;
        hop.tokenOut = USDC;

        hop.stable = true;

        hop.expectedAmountIn = 0.001 ether;
        hop.expectedAmountOut = 1442107;
        hop.minAmountOut = 1400000;

        verifier.verify(hop);
    }

    function testWrongFactory() public {
        MultiProtocolTypes.Hop memory hop = slipstreamHop(THIRD, SECOND_POOL, 50);

        vm.expectRevert("Pool factory mismatch");

        verifier.verify(hop);
    }

    function testWrongTickSpacing() public {
        MultiProtocolTypes.Hop memory hop = slipstreamHop(SECOND, SECOND_POOL, 100);

        vm.expectRevert("Slipstream pool mismatch");

        verifier.verify(hop);
    }

    function testWrongUniswapFee() public {
        MultiProtocolTypes.Hop memory hop = uniswapHop();

        hop.fee = 500;

        vm.expectRevert("Uniswap pool mismatch");

        verifier.verify(hop);
    }

    function testInvalidPool() public {
        MultiProtocolTypes.Hop memory hop = uniswapHop();

        hop.pool = address(0);

        vm.expectRevert("Invalid pool");

        verifier.verify(hop);
    }

    function testIdenticalTokens() public {
        MultiProtocolTypes.Hop memory hop = uniswapHop();

        hop.tokenOut = hop.tokenIn;

        vm.expectRevert("Identical tokens");

        verifier.verify(hop);
    }

    function testZeroMinimumOutput() public {
        MultiProtocolTypes.Hop memory hop = uniswapHop();

        hop.minAmountOut = 0;

        vm.expectRevert("Invalid amounts");

        verifier.verify(hop);
    }

    function testInvalidMinimumOutput() public {
        MultiProtocolTypes.Hop memory hop = uniswapHop();

        hop.minAmountOut = hop.expectedAmountOut + 1;

        vm.expectRevert("Invalid amounts");

        verifier.verify(hop);
    }

    function testReverseTokenDirection() public view {
        MultiProtocolTypes.Hop memory hop = uniswapHop();

        hop.tokenIn = USDC;
        hop.tokenOut = WETH;

        hop.expectedAmountIn = 1_000000;
        hop.expectedAmountOut = 692000000000000;
        hop.minAmountOut = 690000000000000;

        verifier.verify(hop);
    }

    function testWrongChain() public {
        vm.chainId(1);

        vm.expectRevert("Wrong chain");

        verifier.verify(uniswapHop());
    }
}
