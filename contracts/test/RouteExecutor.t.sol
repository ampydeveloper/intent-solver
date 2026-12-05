// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {RouteExecutor} from "../src/RouteExecutor.sol";

import {ExecutionTypes} from "../src/ExecutionTypes.sol";

import {IUniswapRouter} from "../src/interfaces/IUniswapRouter.sol";

import {IAerodromeRouter} from "../src/interfaces/IAerodromeRouter.sol";

contract MockToken is ERC20 {
    constructor(string memory name, string memory symbol) ERC20(name, symbol) {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

contract MockFactory {}

contract MockRouter is

    IUniswapRouter,
    IAerodromeRouter
{
    uint256 public rateBps = 10000;

    function setRate(uint256 newRate) external {
        rateBps = newRate;
    }

    function exactInputSingle(ExactInputSingleParams calldata params) external payable returns (uint256 amountOut) {
        amountOut = params.amountIn * rateBps / 10000;

        require(amountOut >= params.amountOutMinimum, "Mock slippage");

        require(IERC20(params.tokenIn).transferFrom(msg.sender, address(this), params.amountIn), "Mock transfer failed");

        MockToken(params.tokenOut).mint(params.recipient, amountOut);
    }

    function swapExactTokensForTokens(
        uint256 amountIn,
        uint256 amountOutMin,
        IAerodromeRouter.Route[] calldata routes,
        address to,
        uint256 deadline
    ) external returns (uint256[] memory amounts) {
        require(block.timestamp <= deadline, "Mock expired");

        require(routes.length == 1, "Mock invalid route");

        uint256 output = amountIn * rateBps / 10000;

        require(output >= amountOutMin, "Mock slippage");

        require(IERC20(routes[0].from).transferFrom(msg.sender, address(this), amountIn), "Mock transfer failed");

        MockToken(routes[0].to).mint(to, output);

        amounts = new uint256[](2);

        amounts[0] = amountIn;

        amounts[1] = output;
    }
}

contract RouteExecutorTest is Test {
    MockToken internal tokenA;

    MockToken internal tokenB;

    MockToken internal tokenC;

    MockRouter internal uniswap;

    MockRouter internal aerodrome;

    RouteExecutor internal executor;

    function setUp() public virtual {
        tokenA = new MockToken("Token A", "TKA");

        tokenB = new MockToken("Token B", "TKB");

        tokenC = new MockToken("Token C", "TKC");

        uniswap = new MockRouter();

        aerodrome = new MockRouter();

        MockFactory factory = new MockFactory();

        executor = new RouteExecutor(address(uniswap), address(aerodrome), address(factory));

        executor.setAllowedToken(address(tokenA), true);

        executor.setAllowedToken(address(tokenB), true);

        executor.setAllowedToken(address(tokenC), true);

        tokenA.mint(address(this), 10000 ether);

        tokenA.approve(address(executor), type(uint256).max);
    }

    function makeHop(ExecutionTypes.Dex dex, address from, address to, uint256 minimum)
        internal
        pure
        returns (ExecutionTypes.SwapHop memory)
    {
        return ExecutionTypes.SwapHop({
            dex: dex, tokenIn: from, tokenOut: to, fee: 500, stable: false, minAmountOut: minimum
        });
    }

    function makePlan() internal view returns (ExecutionTypes.ExecutionPlan memory plan) {
        plan.tokenIn = address(tokenA);

        plan.tokenOut = address(tokenB);

        plan.amountIn = 1000 ether;

        plan.minAmountOut = 990 ether;

        plan.deadline = block.timestamp + 60;

        plan.routes = new ExecutionTypes.Route[](1);

        plan.routes[0].amountIn = 1000 ether;

        plan.routes[0].hops = new ExecutionTypes.SwapHop[](1);

        plan.routes[0].hops[0] = makeHop(ExecutionTypes.Dex.UNISWAP_V3, address(tokenA), address(tokenB), 990 ether);
    }

    function testDirectSwap() public {
        uint256 output = executor.executeRoute(makePlan());

        assertEq(output, 1000 ether);

        assertEq(tokenB.balanceOf(address(this)), 1000 ether);
    }

    function testAerodromeSwap() public {
        ExecutionTypes.ExecutionPlan memory plan = makePlan();

        plan.routes[0].hops[0].dex = ExecutionTypes.Dex.AERODROME;

        assertEq(executor.executeRoute(plan), 1000 ether);
    }

    function testMultiHopSwap() public {
        ExecutionTypes.ExecutionPlan memory plan = makePlan();

        plan.routes[0].hops = new ExecutionTypes.SwapHop[](2);

        plan.routes[0].hops[0] = makeHop(ExecutionTypes.Dex.UNISWAP_V3, address(tokenA), address(tokenC), 990 ether);

        plan.routes[0].hops[1] = makeHop(ExecutionTypes.Dex.AERODROME, address(tokenC), address(tokenB), 990 ether);

        assertEq(executor.executeRoute(plan), 1000 ether);

        assertEq(tokenC.balanceOf(address(executor)), 0);
    }

    function testSplitSwap() public {
        ExecutionTypes.ExecutionPlan memory plan = makePlan();

        plan.routes = new ExecutionTypes.Route[](2);

        plan.routes[0].amountIn = 600 ether;

        plan.routes[1].amountIn = 400 ether;

        plan.routes[0].hops = new ExecutionTypes.SwapHop[](1);

        plan.routes[1].hops = new ExecutionTypes.SwapHop[](1);

        plan.routes[0].hops[0] = makeHop(ExecutionTypes.Dex.UNISWAP_V3, address(tokenA), address(tokenB), 590 ether);

        plan.routes[1].hops[0] = makeHop(ExecutionTypes.Dex.AERODROME, address(tokenA), address(tokenB), 390 ether);

        assertEq(executor.executeRoute(plan), 1000 ether);
    }

    function testAllowanceCleared() public {
        executor.executeRoute(makePlan());

        assertEq(tokenA.allowance(address(executor), address(uniswap)), 0);
    }

    function testExistingBalancesPreserved() public {
        tokenA.mint(address(executor), 100 ether);

        tokenB.mint(address(executor), 200 ether);

        executor.executeRoute(makePlan());

        assertEq(tokenA.balanceOf(address(executor)), 100 ether);

        assertEq(tokenB.balanceOf(address(executor)), 200 ether);
    }
}
