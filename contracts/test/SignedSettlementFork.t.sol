// SPDX-License-Identifier: GPL-2.0-or-later
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {AtomicIntentExecutor} from "../src/AtomicIntentExecutor.sol";

import {ExecutionTypes} from "../src/ExecutionTypes.sol";

import {BaseAddresses} from "../src/BaseAddresses.sol";

import {IUniswapXReactor} from "../src/interfaces/IUniswapXReactor.sol";

import {IPermit2Fork} from "../src/interfaces/IPermit2Fork.sol";

import {IUniswapQuoterV2} from "../src/interfaces/IForkProtocols.sol";

import {SignedOrderFactory} from "./helpers/SignedOrderFactory.sol";

contract SignedSettlementForkTest is Test, SignedOrderFactory {
    AtomicIntentExecutor internal executor;

    IERC20 internal usdc;
    IERC20 internal weth;

    uint256 internal swapperKey;
    uint256 internal cosignerKey;

    address internal swapper;
    address internal cosigner;

    uint256 internal constant AMOUNT_IN = 100e6;

    uint256 internal constant NONCE = 60001;

    uint256 internal constant BPS = 10000;

    uint256 internal constant SURPLUS_BPS = 100;

    struct Fixture {


        IUniswapXReactor.SignedOrder signed;

        ExecutionTypes.ExecutionPlan plan;

        bytes32 orderHash;

        uint256 requiredOutput;

        uint256 minimumProfit;

        uint256 quotedOutput;
    }

    function setUp() public {
        vm.createSelectFork(vm.envString("BASE_RPC_URL"), vm.envUint("BASE_FORK_BLOCK"));

        assertEq(block.chainid, 8453);

        swapperKey = uint256(keccak256("phase6d-test-swapper"));

        cosignerKey = uint256(keccak256("phase6d-test-cosigner"));

        swapper = vm.addr(swapperKey);

        cosigner = vm.addr(cosignerKey);

        vm.label(swapper, "Test Swapper");

        vm.label(cosigner, "Test Cosigner");

        usdc = IERC20(BaseAddresses.USDC);

        weth = IERC20(BaseAddresses.WETH);

        executor = new AtomicIntentExecutor(
            BaseAddresses.UNISWAPX_REACTOR,
            BaseAddresses.UNISWAP_ROUTER,
            BaseAddresses.AERODROME_ROUTER,
            BaseAddresses.AERODROME_FACTORY
        );

        executor.setAllowedToken(BaseAddresses.USDC, true);

        executor.setAllowedToken(BaseAddresses.WETH, true);

        deal(BaseAddresses.USDC, swapper, 1000e6);

        deal(BaseAddresses.WETH, swapper, 0);

        vm.prank(swapper);

        usdc.approve(BaseAddresses.PERMIT2, type(uint256).max);

        assertFalse(nonceUsed(NONCE));
    }

    function nonceUsed(uint256 nonce) internal view returns (bool) {
        uint256 word = nonce >> 8;

        uint256 bit = nonce & 255;

        uint256 bitmap = IPermit2Fork(BaseAddresses.PERMIT2).nonceBitmap(swapper, word);

        return (bitmap & (uint256(1) << bit)) != 0;
    }

    function bestQuote() internal returns (uint256 bestOutput, uint24 bestFee) {
        uint24[4] memory fees = [uint24(100), uint24(500), uint24(3000), uint24(10000)];

        for (uint256 i = 0; i < fees.length; ++i) {
            try IUniswapQuoterV2(BaseAddresses.UNISWAP_QUOTER)
                .quoteExactInputSingle(
                    IUniswapQuoterV2.QuoteExactInputSingleParams({
                        tokenIn: BaseAddresses.USDC,
                        tokenOut: BaseAddresses.WETH,
                        amountIn: AMOUNT_IN,
                        fee: fees[i],
                        sqrtPriceLimitX96: 0
                    })
                ) returns (
                uint256 amountOut, uint160, uint32, uint256
            ) {
                if (amountOut > bestOutput) {
                    bestOutput = amountOut;

                    bestFee = fees[i];
                }
            } catch {}
        }

        require(bestOutput > 0, "No usable quote");
    }

    function createFixture(uint256 deadline) internal returns (Fixture memory f) {
        (uint256 quote, uint24 fee) = bestQuote();

        f.quotedOutput = quote;

        f.requiredOutput = quote * (BPS - SURPLUS_BPS) / BPS;

        f.minimumProfit = (quote - f.requiredOutput) / 2;

        OrderParameters memory p;

        p.reactor = BaseAddresses.UNISWAPX_REACTOR;

        p.permit2 = BaseAddresses.PERMIT2;

        p.tokenIn = BaseAddresses.USDC;

        p.tokenOut = BaseAddresses.WETH;

        p.swapper = swapper;

        p.cosigner = cosigner;

        p.amountIn = AMOUNT_IN;

        p.amountOut = f.requiredOutput;

        p.nonce = NONCE;

        p.deadline = deadline;

        p.swapperKey = swapperKey;

        p.cosignerKey = cosignerKey;

        (f.signed, f.orderHash) = buildSignedOrder(p);

        f.plan.tokenIn = BaseAddresses.USDC;

        f.plan.tokenOut = BaseAddresses.WETH;

        f.plan.amountIn = AMOUNT_IN;

        f.plan.minAmountOut = f.requiredOutput + f.minimumProfit;

        f.plan.deadline = deadline;

        f.plan.routes = new ExecutionTypes.Route[](1);

        f.plan.routes[0].amountIn = AMOUNT_IN;

        f.plan.routes[0].hops = new ExecutionTypes.SwapHop[](1);

        f.plan.routes[0].hops[0] = ExecutionTypes.SwapHop({
            dex: ExecutionTypes.Dex.UNISWAP_V3,
            tokenIn: BaseAddresses.USDC,
            tokenOut: BaseAddresses.WETH,
            fee: fee,
            stable: false,
            minAmountOut: f.plan.minAmountOut
        });
    }

    function settle(Fixture memory f) internal returns (uint256) {
        return executor.settleIntent(f.signed, f.plan, f.orderHash, f.minimumProfit);
    }

    function assertAllowancesCleared() internal view {
        assertEq(usdc.allowance(address(executor), BaseAddresses.UNISWAP_ROUTER), 0);

        assertEq(weth.allowance(address(executor), BaseAddresses.UNISWAPX_REACTOR), 0);
    }

    function testRealSignedSettlement() public {
        Fixture memory f = createFixture(block.timestamp + 600);

        uint256 swapperInputBefore = usdc.balanceOf(swapper);

        uint256 swapperOutputBefore = weth.balanceOf(swapper);

        uint256 executorOutputBefore = weth.balanceOf(address(executor));

        uint256 gasBefore = gasleft();

        uint256 profit = settle(f);

        uint256 gasUsed = gasBefore - gasleft();

        assertEq(usdc.balanceOf(swapper), swapperInputBefore - AMOUNT_IN);

        assertEq(weth.balanceOf(swapper), swapperOutputBefore + f.requiredOutput);

        assertEq(weth.balanceOf(address(executor)), executorOutputBefore + profit);

        assertEq(usdc.balanceOf(address(executor)), 0);

        assertGe(profit, f.minimumProfit);

        assertTrue(nonceUsed(NONCE));

        assertAllowancesCleared();

        emit log_named_bytes32("Order hash", f.orderHash);

        emit log_named_uint("Input USDC", AMOUNT_IN);

        emit log_named_uint("Quoted WETH", f.quotedOutput);

        emit log_named_uint("Required WETH", f.requiredOutput);

        emit log_named_uint("Executor token surplus", profit);

        emit log_named_uint("Settlement call gas", gasUsed);
    }

    function testRealSettlementPreservesBalances() public {
        deal(BaseAddresses.USDC, address(executor), 25e6);

        deal(BaseAddresses.WETH, address(executor), 0.01 ether);

        Fixture memory f = createFixture(block.timestamp + 600);

        uint256 profit = settle(f);

        assertEq(usdc.balanceOf(address(executor)), 25e6);

        assertEq(weth.balanceOf(address(executor)), 0.01 ether + profit);

        assertAllowancesCleared();
    }

    function testRejectInvalidSwapperSignature() public {
        Fixture memory f = createFixture(block.timestamp + 600);

        f.signed.sig = new bytes(65);

        uint256 beforeBalance = usdc.balanceOf(swapper);

        vm.expectRevert();

        settle(f);

        assertEq(usdc.balanceOf(swapper), beforeBalance);

        assertFalse(nonceUsed(NONCE));
    }

    function testRejectWrongOrderHash() public {
        Fixture memory f = createFixture(block.timestamp + 600);

        f.orderHash = keccak256("incorrect-order-hash");

        vm.expectRevert();

        settle(f);

        assertFalse(nonceUsed(NONCE));
    }

    function testRejectExpiredSignedOrder() public {
        Fixture memory f = createFixture(block.timestamp + 10);

        vm.warp(block.timestamp + 11);

        // Keep the execution plan valid
        // so the signed order itself is expired.

        f.plan.deadline = block.timestamp + 60;

        vm.expectRevert();

        settle(f);

        assertFalse(nonceUsed(NONCE));
    }

    function testRejectReplay() public {
        Fixture memory f = createFixture(block.timestamp + 600);

        settle(f);

        assertTrue(nonceUsed(NONCE));

        uint256 inputAfter = usdc.balanceOf(swapper);

        uint256 outputAfter = weth.balanceOf(swapper);

        vm.expectRevert();

        settle(f);

        assertEq(usdc.balanceOf(swapper), inputAfter);

        assertEq(weth.balanceOf(swapper), outputAfter);
    }

    function testRejectInsufficientProfit() public {
        Fixture memory f = createFixture(block.timestamp + 600);

        f.minimumProfit = f.quotedOutput;

        uint256 inputBefore = usdc.balanceOf(swapper);

        vm.expectRevert();

        settle(f);

        assertEq(usdc.balanceOf(swapper), inputBefore);

        assertFalse(nonceUsed(NONCE));

        assertAllowancesCleared();
    }

    function testRejectUnauthorizedSettlement() public {
        Fixture memory f = createFixture(block.timestamp + 600);

        vm.expectRevert();

        vm.prank(swapper);

        executor.settleIntent(f.signed, f.plan, f.orderHash, f.minimumProfit);

        assertFalse(nonceUsed(NONCE));
    }

    function testRejectMissingPermit2Allowance() public {
        Fixture memory f = createFixture(block.timestamp + 600);

        vm.prank(swapper);

        usdc.approve(BaseAddresses.PERMIT2, 0);

        vm.expectRevert();

        settle(f);

        assertFalse(nonceUsed(NONCE));
    }

    function testRejectInsufficientSwapperBalance() public {
        Fixture memory f = createFixture(block.timestamp + 600);

        deal(BaseAddresses.USDC, swapper, AMOUNT_IN - 1);

        vm.expectRevert();

        settle(f);

        assertFalse(nonceUsed(NONCE));
    }

    function testRealSlippageAtomicRollback() public {
        Fixture memory f = createFixture(block.timestamp + 600);

        uint256 impossibleOutput = f.quotedOutput * 2;

        f.plan.minAmountOut = impossibleOutput;

        f.plan.routes[0].hops[0].minAmountOut = impossibleOutput;

        uint256 inputBefore = usdc.balanceOf(swapper);

        uint256 outputBefore = weth.balanceOf(swapper);

        vm.expectRevert();

        settle(f);

        assertEq(usdc.balanceOf(swapper), inputBefore);

        assertEq(weth.balanceOf(swapper), outputBefore);

        assertEq(usdc.balanceOf(address(executor)), 0);

        assertEq(weth.balanceOf(address(executor)), 0);

        assertFalse(nonceUsed(NONCE));

        assertAllowancesCleared();
    }
}
