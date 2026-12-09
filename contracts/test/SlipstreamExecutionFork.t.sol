// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {MultiProtocolTypes} from "./helpers/multiprotocol/MultiProtocolTypes.sol";

import {SlipstreamRouterRegistry} from "./helpers/multiprotocol/SlipstreamRouterRegistry.sol";

import {SlipstreamSimulationHarness} from "./helpers/multiprotocol/SlipstreamSimulationHarness.sol";

interface IHistoricalSlipstreamQuoter {
    struct QuoteExactInputSingleParams {


        address tokenIn;
        address tokenOut;

        uint256 amountIn;

        int24 tickSpacing;

        uint160 sqrtPriceLimitX96;
    }

    function quoteExactInputSingle(QuoteExactInputSingleParams calldata params)
        external
        returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed, uint256 gasEstimate);
}

contract SlipstreamExecutionForkTest is Test {
    address constant USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;

    address constant WETH = 0x4200000000000000000000000000000000000006;

    address constant INITIAL_FACTORY = 0x5e7BB104d84c7CB9B682AaC2F3d509f5F406809A;

    address constant SECOND_FACTORY = 0xaDe65c38CD4849aDBA595a4323a8C7DdfE89716a;

    address constant THIRD_FACTORY = 0xf8f2eB4940CFE7d13603DDDD87f123820Fc061Ef;

    address constant INITIAL_POOL = 0xb2cc224c1c9feE385f8ad6a55b4d94E92359DC59;

    address constant SECOND_POOL = 0xc758d81B9b81A6FCDAd075bD471874A2c46B54e0;

    address constant THIRD_POOL = 0x3FE04A59Ebd38cF06080a6F60a98D124eb59392A;

    address constant INITIAL_ROUTER = 0xBE6D8f0d05cC4be24d5167a3eF062215bE6D18a5;

    address constant SECOND_ROUTER = 0xcbBb8035cAc7D4B3Ca7aBb74cF7BdF900215Ce0D;

    address constant THIRD_ROUTER = 0x698Cb2b6dd822994581fEa6eA4Fc755d1363A92F;

    SlipstreamSimulationHarness harness;

    function setUp() public {
        require(
            keccak256(bytes(vm.envString("EXECUTION_MODE"))) == keccak256(bytes("simulation")), "Simulation required"
        );

        require(!vm.envBool("ENABLE_AUTO_EXECUTION"), "Auto execution disabled");

        require(!vm.envBool("ENABLE_FLASH_LOANS"), "Flash loans disabled");

        vm.createSelectFork(vm.envString("BASE_RPC_URL"), 66961043);

        assertEq(block.chainid, 8453);
        assertEq(block.number, 66961043);

        harness = new SlipstreamSimulationHarness();
    }

    function createHop(
        address factory,
        address pool,
        address quoter,
        int24 spacing,
        address tokenIn,
        address tokenOut,
        uint256 amountIn
    ) internal returns (MultiProtocolTypes.Hop memory hop) {
        require(quoter.code.length > 0, "Missing quoter");

        (bool ok, bytes memory result) = quoter.staticcall(abi.encodeWithSignature("factory()"));

        require(ok && result.length == 32 && abi.decode(result, (address)) == factory, "Quoter factory mismatch");

        (uint256 quotedOutput,,,) = IHistoricalSlipstreamQuoter(quoter)
            .quoteExactInputSingle(
                IHistoricalSlipstreamQuoter.QuoteExactInputSingleParams({
                    tokenIn: tokenIn, tokenOut: tokenOut, amountIn: amountIn, tickSpacing: spacing, sqrtPriceLimitX96: 0
                })
            );

        assertGt(quotedOutput, 0);

        hop.protocol = MultiProtocolTypes.Protocol.SLIPSTREAM;

        hop.factory = factory;
        hop.pool = pool;

        hop.tokenIn = tokenIn;
        hop.tokenOut = tokenOut;

        hop.tickSpacing = spacing;

        hop.expectedAmountIn = amountIn;

        hop.expectedAmountOut = quotedOutput;

        hop.minAmountOut = quotedOutput * 9950 / 10000;
    }

    function initialHop() internal returns (MultiProtocolTypes.Hop memory) {
        return
            createHop(
                INITIAL_FACTORY, INITIAL_POOL, vm.envAddress("SLIPSTREAM_INITIAL_QUOTER"), 100, USDC, WETH, 1_000000
            );
    }

    function verifySwap(MultiProtocolTypes.Hop memory hop) internal {
        uint256 input = hop.expectedAmountIn;

        deal(hop.tokenIn, address(harness), input * 2);

        uint256 inputBefore = IERC20(hop.tokenIn).balanceOf(address(harness));

        uint256 outputBefore = IERC20(hop.tokenOut).balanceOf(address(harness));

        uint256 gasBefore = gasleft();

        uint256 actualOutput = harness.simulateSwap(hop, input, block.timestamp + 60);

        uint256 measuredGas = gasBefore - gasleft();

        assertEq(actualOutput, hop.expectedAmountOut, "Quote mismatch");

        assertEq(IERC20(hop.tokenIn).balanceOf(address(harness)), inputBefore - input);

        assertEq(IERC20(hop.tokenOut).balanceOf(address(harness)), outputBefore + actualOutput);

        address router = SlipstreamRouterRegistry.routerFor(hop.factory);

        assertEq(IERC20(hop.tokenIn).allowance(address(harness), router), 0);

        emit log_named_address("Factory", hop.factory);

        emit log_named_address("Pool", hop.pool);

        emit log_named_uint("Input", input);

        emit log_named_uint("Expected output", hop.expectedAmountOut);

        emit log_named_uint("Actual output", actualOutput);

        emit log_named_uint("Measured call gas", measuredGas);
    }

    function testInitialRouterBinding() public view {
        assertEq(SlipstreamRouterRegistry.verifiedRouter(INITIAL_FACTORY), INITIAL_ROUTER);
    }

    function testSecondRouterBinding() public view {
        assertEq(SlipstreamRouterRegistry.verifiedRouter(SECOND_FACTORY), SECOND_ROUTER);
    }

    function testThirdRouterBinding() public view {
        assertEq(SlipstreamRouterRegistry.verifiedRouter(THIRD_FACTORY), THIRD_ROUTER);
    }

    function testInitialSwap() public {
        verifySwap(initialHop());
    }

    function testSecondSwap() public {
        verifySwap(
            createHop(SECOND_FACTORY, SECOND_POOL, vm.envAddress("SLIPSTREAM_SECOND_QUOTER"), 50, USDC, WETH, 1_000000)
        );
    }

    function testThirdSwap() public {
        verifySwap(
            createHop(THIRD_FACTORY, THIRD_POOL, vm.envAddress("SLIPSTREAM_THIRD_QUOTER"), 50, USDC, WETH, 1_000000)
        );
    }

    function testReverseSwap() public {
        verifySwap(
            createHop(
                INITIAL_FACTORY, INITIAL_POOL, vm.envAddress("SLIPSTREAM_INITIAL_QUOTER"), 100, WETH, USDC, 0.001 ether
            )
        );
    }

    function testUnauthorizedCaller() public {
        MultiProtocolTypes.Hop memory hop = initialHop();

        vm.prank(address(0x1234));

        vm.expectRevert("Unauthorized");

        harness.simulateSwap(hop, hop.expectedAmountIn, block.timestamp + 60);
    }

    function testExpiredSwap() public {
        MultiProtocolTypes.Hop memory hop = initialHop();

        vm.expectRevert("Execution expired");

        harness.simulateSwap(hop, hop.expectedAmountIn, block.timestamp - 1);
    }

    function testInsufficientCapital() public {
        MultiProtocolTypes.Hop memory hop = initialHop();

        vm.expectRevert("Insufficient input balance");

        harness.simulateSwap(hop, hop.expectedAmountIn, block.timestamp + 60);
    }

    function testQuotedInputMismatch() public {
        MultiProtocolTypes.Hop memory hop = initialHop();

        vm.expectRevert("Quoted input mismatch");

        harness.simulateSwap(hop, hop.expectedAmountIn + 1, block.timestamp + 60);
    }

    function testWrongPool() public {
        MultiProtocolTypes.Hop memory hop = initialHop();

        hop.pool = SECOND_POOL;

        vm.expectRevert("Pool factory mismatch");

        harness.simulateSwap(hop, hop.expectedAmountIn, block.timestamp + 60);
    }

    function testSlippageRollback() public {
        MultiProtocolTypes.Hop memory hop = initialHop();

        uint256 input = hop.expectedAmountIn;

        deal(USDC, address(harness), input);

        uint256 outputBefore = IERC20(WETH).balanceOf(address(harness));

        hop.expectedAmountOut += 1;
        hop.minAmountOut = hop.expectedAmountOut;

        vm.expectRevert();

        harness.simulateSwap(hop, input, block.timestamp + 60);

        assertEq(IERC20(USDC).balanceOf(address(harness)), input);

        assertEq(IERC20(WETH).balanceOf(address(harness)), outputBefore);

        assertEq(IERC20(USDC).allowance(address(harness), INITIAL_ROUTER), 0);
    }
}
