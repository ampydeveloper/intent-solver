// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {RouteExecutor} from "../src/RouteExecutor.sol";

import {ExecutionTypes} from "../src/ExecutionTypes.sol";

import {IUniswapRouter} from "../src/interfaces/IUniswapRouter.sol";

import {MockToken, MockRouter, MockFactory} from "./RouteExecutor.t.sol";

contract AdversarialRouter is IUniswapRouter {
    enum Mode {
        NORMAL,
        FALSE_OUTPUT,
        NO_OUTPUT,
        PARTIAL_INPUT,
        REENTER
    }

    Mode public mode;

    address public target;

    bytes public reentryData;

    bool public reentrySucceeded;

    function configure(Mode newMode, address newTarget, bytes calldata data) external {
        mode = newMode;

        target = newTarget;

        reentryData = data;

        reentrySucceeded = false;
    }

    function exactInputSingle(ExactInputSingleParams calldata params)
        external
        payable
        override
        returns (uint256 amountOut)
    {
        uint256 input = params.amountIn;

        if (mode == Mode.PARTIAL_INPUT) {
            input -= 1;
        }

        require(IERC20(params.tokenIn).transferFrom(msg.sender, address(this), input), "Input transfer failed");

        if (mode == Mode.REENTER) {
            (bool success,) = target.call(reentryData);

            reentrySucceeded = success;

            require(!success, "Reentrancy unexpectedly succeeded");
        }

        amountOut = params.amountIn;

        if (mode != Mode.NO_OUTPUT) {
            MockToken(params.tokenOut).mint(params.recipient, amountOut);
        }

        if (mode == Mode.FALSE_OUTPUT) {
            amountOut += 1 ether;
        }
    }
}

contract RouterSecurityTest is Test {
    MockToken internal tokenA;

    MockToken internal tokenB;

    AdversarialRouter internal router;

    RouteExecutor internal executor;

    function setUp() public {
        tokenA = new MockToken("Token A", "TKA");

        tokenB = new MockToken("Token B", "TKB");

        router = new AdversarialRouter();

        MockRouter aerodrome = new MockRouter();

        MockFactory factory = new MockFactory();

        executor = new RouteExecutor(address(router), address(aerodrome), address(factory));

        executor.setAllowedToken(address(tokenA), true);

        executor.setAllowedToken(address(tokenB), true);

        tokenA.mint(address(this), 1000 ether);

        tokenA.approve(address(executor), type(uint256).max);
    }

    function makePlan() internal view returns (ExecutionTypes.ExecutionPlan memory plan) {
        plan.tokenIn = address(tokenA);

        plan.tokenOut = address(tokenB);

        plan.amountIn = 100 ether;

        plan.minAmountOut = 99 ether;

        plan.deadline = block.timestamp + 60;

        plan.routes = new ExecutionTypes.Route[](1);

        plan.routes[0].amountIn = 100 ether;

        plan.routes[0].hops = new ExecutionTypes.SwapHop[](1);

        plan.routes[0].hops[0] = ExecutionTypes.SwapHop({
            dex: ExecutionTypes.Dex.UNISWAP_V3,
            tokenIn: address(tokenA),
            tokenOut: address(tokenB),
            fee: 500,
            stable: false,
            minAmountOut: 99 ether
        });
    }

    function testRejectFalseRouterOutput() public {
        router.configure(AdversarialRouter.Mode.FALSE_OUTPUT, address(0), bytes(""));

        vm.expectRevert(bytes("Router output mismatch"));

        executor.executeRoute(makePlan());
    }

    function testRejectMissingRouterOutput() public {
        router.configure(AdversarialRouter.Mode.NO_OUTPUT, address(0), bytes(""));

        vm.expectRevert(bytes("Router output mismatch"));

        executor.executeRoute(makePlan());
    }

    function testRejectPartialInput() public {
        router.configure(AdversarialRouter.Mode.PARTIAL_INPUT, address(0), bytes(""));

        vm.expectRevert(bytes("Unexpected input spent"));

        executor.executeRoute(makePlan());
    }

    function testRejectRouterReentry() public {
        ExecutionTypes.ExecutionPlan memory plan = makePlan();

        bytes memory data = abi.encodeCall(RouteExecutor.executeRoute, (plan));

        router.configure(AdversarialRouter.Mode.REENTER, address(executor), data);

        uint256 received = executor.executeRoute(plan);

        assertEq(received, 100 ether);

        assertFalse(router.reentrySucceeded());
    }

    function testMaliciousRouterRollback() public {
        router.configure(AdversarialRouter.Mode.FALSE_OUTPUT, address(0), bytes(""));

        uint256 beforeBalance = tokenA.balanceOf(address(this));

        vm.expectRevert(bytes("Router output mismatch"));

        executor.executeRoute(makePlan());

        assertEq(tokenA.balanceOf(address(this)), beforeBalance);

        assertEq(tokenB.balanceOf(address(this)), 0);

        assertEq(tokenA.allowance(address(executor), address(router)), 0);
    }
}
