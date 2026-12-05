// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";

import {AtomicIntentExecutor} from "../src/AtomicIntentExecutor.sol";

import {ExecutionTypes} from "../src/ExecutionTypes.sol";

import {IUniswapXReactor} from "../src/interfaces/IUniswapXReactor.sol";

import {MockToken, MockRouter, MockFactory} from "./RouteExecutor.t.sol";

import {MockIntentReactor} from "./mocks/MockIntentReactor.sol";

contract AtomicIntentExecutorTest is Test {
    MockToken internal tokenA;
    MockToken internal tokenB;

    MockRouter internal uniswap;
    MockRouter internal aerodrome;

    MockIntentReactor internal reactor;

    AtomicIntentExecutor internal executor;

    address internal swapper;
    address internal feeRecipient;

    bytes32 internal constant ORDER_HASH = keccak256("atomic-test-order");

    uint256 internal constant INPUT_AMOUNT = 1000 ether;

    uint256 internal constant USER_OUTPUT = 990 ether;

    uint256 internal constant PROTOCOL_FEE = 10 ether;

    uint256 internal constant MIN_PROFIT = 5 ether;

    function setUp() public {
        swapper = makeAddr("swapper");

        feeRecipient = makeAddr("feeRecipient");

        tokenA = new MockToken("Token A", "TKA");

        tokenB = new MockToken("Token B", "TKB");

        uniswap = new MockRouter();

        aerodrome = new MockRouter();

        MockFactory factory = new MockFactory();

        reactor = new MockIntentReactor();

        executor = new AtomicIntentExecutor(address(reactor), address(uniswap), address(aerodrome), address(factory));

        executor.setAllowedToken(address(tokenA), true);

        executor.setAllowedToken(address(tokenB), true);

        // Artificial exchange rate: 1.02.
        uniswap.setRate(10200);

        aerodrome.setRate(10200);

        tokenA.mint(swapper, 10000 ether);

        vm.prank(swapper);

        tokenA.approve(address(reactor), type(uint256).max);
    }

    function makePlan() internal view returns (ExecutionTypes.ExecutionPlan memory plan) {
        plan.tokenIn = address(tokenA);

        plan.tokenOut = address(tokenB);

        plan.amountIn = INPUT_AMOUNT;

        plan.minAmountOut = 1005 ether;

        plan.deadline = block.timestamp + 60;

        plan.routes = new ExecutionTypes.Route[](1);

        plan.routes[0].amountIn = INPUT_AMOUNT;

        plan.routes[0].hops = new ExecutionTypes.SwapHop[](1);

        plan.routes[0].hops[0] = ExecutionTypes.SwapHop({
            dex: ExecutionTypes.Dex.UNISWAP_V3,
            tokenIn: address(tokenA),
            tokenOut: address(tokenB),
            fee: 500,
            stable: false,
            minAmountOut: 1005 ether
        });
    }

    function makeOrder() internal returns (IUniswapXReactor.SignedOrder memory signedOrder) {
        IUniswapXReactor.ResolvedOrder memory order;

        order.info = IUniswapXReactor.OrderInfo({
            reactor: address(reactor),
            swapper: swapper,
            nonce: 1,
            deadline: block.timestamp + 60,
            additionalValidationContract: address(0),
            additionalValidationData: bytes("")
        });

        order.input =
            IUniswapXReactor.InputToken({token: address(tokenA), amount: INPUT_AMOUNT, maxAmount: INPUT_AMOUNT});

        order.outputs = new IUniswapXReactor.OutputToken[](2);

        order.outputs[0] =
            IUniswapXReactor.OutputToken({token: address(tokenB), amount: USER_OUTPUT, recipient: swapper});

        order.outputs[1] =
            IUniswapXReactor.OutputToken({token: address(tokenB), amount: PROTOCOL_FEE, recipient: feeRecipient});

        order.sig = hex"1234";

        order.hash = ORDER_HASH;

        signedOrder = IUniswapXReactor.SignedOrder({order: abi.encode(order), sig: hex"1234"});

        vm.prank(swapper);

        reactor.authorizeOrder(signedOrder.order);
    }

    function executeSettlement() internal returns (uint256) {
        return executor.settleIntent(makeOrder(), makePlan(), ORDER_HASH, MIN_PROFIT);
    }

    // ========================================
    // SUCCESSFUL SETTLEMENT TESTS
    // ========================================

    function testAtomicSettlement() public {
        uint256 profit = executeSettlement();

        assertEq(profit, 20 ether);

        assertEq(tokenB.balanceOf(swapper), USER_OUTPUT);

        assertEq(tokenB.balanceOf(feeRecipient), PROTOCOL_FEE);

        assertEq(tokenB.balanceOf(address(executor)), 20 ether);

        assertEq(tokenA.balanceOf(swapper), 9000 ether);
    }

    function testPreserveExistingBalances() public {
        tokenA.mint(address(executor), 100 ether);

        tokenB.mint(address(executor), 200 ether);

        uint256 profit = executeSettlement();

        assertEq(profit, 20 ether);

        assertEq(tokenA.balanceOf(address(executor)), 100 ether);

        assertEq(tokenB.balanceOf(address(executor)), 220 ether);
    }

    function testReactorAllowanceCleared() public {
        executeSettlement();

        assertEq(tokenB.allowance(address(executor), address(reactor)), 0);
    }

    function testRouterAllowanceCleared() public {
        executeSettlement();

        assertEq(tokenA.allowance(address(executor), address(uniswap)), 0);
    }

    function testSettlementStateReset() public {
        executeSettlement();

        assertEq(uint256(executor.settlementState()), 0);
    }

    // ========================================
    // AUTHORIZATION TESTS
    // ========================================

    function testUnauthorizedSettlement() public {
        address stranger = makeAddr("stranger");

        IUniswapXReactor.SignedOrder memory order = makeOrder();

        ExecutionTypes.ExecutionPlan memory plan = makePlan();

        vm.expectRevert(abi.encodeWithSignature("OwnableUnauthorizedAccount(address)", stranger));

        vm.prank(stranger);

        executor.settleIntent(order, plan, ORDER_HASH, MIN_PROFIT);
    }

    function testUnauthorizedCallback() public {
        IUniswapXReactor.ResolvedOrder[] memory orders = new IUniswapXReactor.ResolvedOrder[](0);

        vm.expectRevert(bytes("Unauthorized reactor"));

        executor.reactorCallback(orders, bytes(""));
    }

    function testUnexpectedCallback() public {
        IUniswapXReactor.ResolvedOrder[] memory orders = new IUniswapXReactor.ResolvedOrder[](0);

        vm.expectRevert(bytes("Unexpected callback"));

        vm.prank(address(reactor));

        executor.reactorCallback(orders, bytes(""));
    }

    function testWrongOrderHash() public {
        IUniswapXReactor.SignedOrder memory order = makeOrder();

        vm.expectRevert(bytes("Unexpected order hash"));

        executor.settleIntent(order, makePlan(), keccak256("wrong-order"), MIN_PROFIT);
    }

    function testRejectUnauthorizedOrder() public {
        IUniswapXReactor.SignedOrder memory order = makeOrder();

        IUniswapXReactor.ResolvedOrder memory resolved = abi.decode(order.order, (IUniswapXReactor.ResolvedOrder));

        resolved.info.nonce = 999;

        order.order = abi.encode(resolved);

        vm.expectRevert(bytes("Mock order not authorized"));

        executor.settleIntent(order, makePlan(), ORDER_HASH, MIN_PROFIT);
    }

    // ========================================
    // MALICIOUS CALLBACK TESTS
    // ========================================

    function testRejectMissingCallback() public {
        reactor.setMode(MockIntentReactor.Mode.SKIP_CALLBACK);

        IUniswapXReactor.SignedOrder memory order = makeOrder();

        vm.expectRevert(bytes("Callback not completed"));

        executor.settleIntent(order, makePlan(), ORDER_HASH, MIN_PROFIT);
    }

    function testRejectDoubleCallback() public {
        reactor.setMode(MockIntentReactor.Mode.DOUBLE_CALLBACK);

        IUniswapXReactor.SignedOrder memory order = makeOrder();

        vm.expectRevert(bytes("Unexpected callback"));

        executor.settleIntent(order, makePlan(), ORDER_HASH, MIN_PROFIT);
    }

    function testRejectModifiedCallback() public {
        reactor.setMode(MockIntentReactor.Mode.MODIFY_CALLBACK);

        IUniswapXReactor.SignedOrder memory order = makeOrder();

        vm.expectRevert(bytes("Callback data mismatch"));

        executor.settleIntent(order, makePlan(), ORDER_HASH, MIN_PROFIT);
    }

    function testRejectUnderfundedInput() public {
        reactor.setMode(MockIntentReactor.Mode.UNDERFUND_INPUT);

        IUniswapXReactor.SignedOrder memory order = makeOrder();

        vm.expectRevert(bytes("Incorrect received input"));

        executor.settleIntent(order, makePlan(), ORDER_HASH, MIN_PROFIT);
    }

    function testRejectMissingSettlement() public {
        reactor.setMode(MockIntentReactor.Mode.SKIP_SETTLEMENT);

        IUniswapXReactor.SignedOrder memory order = makeOrder();

        vm.expectRevert(bytes("Settlement balance mismatch"));

        executor.settleIntent(order, makePlan(), ORDER_HASH, MIN_PROFIT);
    }

    // ========================================
    // PROFIT AND ROLLBACK TESTS
    // ========================================

    function testRejectInsufficientProfit() public {
        IUniswapXReactor.SignedOrder memory order = makeOrder();

        vm.expectRevert(bytes("Insufficient settlement profit"));

        executor.settleIntent(order, makePlan(), ORDER_HASH, 30 ether);
    }

    function testRejectExpiredPlan() public {
        IUniswapXReactor.SignedOrder memory order = makeOrder();

        ExecutionTypes.ExecutionPlan memory plan = makePlan();

        vm.warp(plan.deadline + 1);

        vm.expectRevert(bytes("Execution expired"));

        executor.settleIntent(order, plan, ORDER_HASH, MIN_PROFIT);
    }

    function testAtomicRollback() public {
        IUniswapXReactor.SignedOrder memory order = makeOrder();

        uint256 balanceBefore = tokenA.balanceOf(swapper);

        vm.expectRevert(bytes("Insufficient settlement profit"));

        executor.settleIntent(order, makePlan(), ORDER_HASH, 100 ether);

        assertEq(tokenA.balanceOf(swapper), balanceBefore);

        assertEq(tokenB.balanceOf(swapper), 0);

        assertEq(tokenB.balanceOf(address(executor)), 0);

        assertFalse(reactor.usedOrders(ORDER_HASH));

        assertEq(uint256(executor.settlementState()), 0);
    }

    function testRejectReplay() public {
        IUniswapXReactor.SignedOrder memory order = makeOrder();

        executor.settleIntent(order, makePlan(), ORDER_HASH, MIN_PROFIT);

        vm.expectRevert(bytes("Mock order already used"));

        executor.settleIntent(order, makePlan(), ORDER_HASH, MIN_PROFIT);
    }
}
