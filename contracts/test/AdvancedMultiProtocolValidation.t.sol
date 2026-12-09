// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";

import {MultiProtocolTypes as T} from "./helpers/multiprotocol/MultiProtocolTypes.sol";

import {MultiProtocolPlanValidator} from "./helpers/multiprotocol/MultiProtocolPlanValidator.sol";

import {ExtendedHistoricalFixtures as F} from "./helpers/multiprotocol/ExtendedHistoricalFixtures.sol";

contract PlanValidationHarness {
    function validate(T.Plan calldata plan) external view {
        MultiProtocolPlanValidator.validate(plan);
    }
}

contract AdvancedMultiProtocolValidationTest is Test {
    uint256 constant HISTORICAL_BLOCK = 66961043;

    PlanValidationHarness validator;

    function setUp() public {
        require(
            keccak256(bytes(vm.envString("EXECUTION_MODE"))) == keccak256(bytes("simulation")), "Simulation required"
        );

        require(!vm.envBool("ENABLE_AUTO_EXECUTION"), "Auto execution disabled");

        require(!vm.envBool("ENABLE_FLASH_LOANS"), "Flash loans disabled");

        vm.createSelectFork(vm.envString("BASE_RPC_URL"), HISTORICAL_BLOCK);

        assertEq(block.chainid, 8453);
        assertEq(block.number, HISTORICAL_BLOCK);

        validator = new PlanValidationHarness();
    }

    function plan() internal view returns (T.Plan memory) {
        return F.aerodromeToUniswap(block.timestamp + 60);
    }

    function reject(T.Plan memory p, string memory reason) internal {
        vm.expectRevert(bytes(reason));
        validator.validate(p);
    }

    function testValidPlan() public view {
        validator.validate(plan());
    }

    function testEmptyRoute() public {
        T.Plan memory p = plan();
        p.hops = new T.Hop[](0);
        reject(p, "Invalid hop count");
    }

    function testSingleHop() public {
        T.Plan memory p = plan();
        p.hops = new T.Hop[](1);
        reject(p, "Invalid hop count");
    }

    function testFourHops() public {
        T.Plan memory p = plan();
        p.hops = new T.Hop[](4);
        reject(p, "Invalid hop count");
    }

    function testUnsupportedBaseToken() public {
        T.Plan memory p = plan();
        p.baseToken = address(0x1234);
        reject(p, "Unsupported base token");
    }

    function testUnsupportedIntermediateToken() public {
        T.Plan memory p = plan();
        p.hops[0].tokenOut = address(0x1234);
        reject(p, "Unsupported token");
    }

    function testIdenticalTokens() public {
        T.Plan memory p = plan();

        // Use the final hop so the premature-cycle
        // check does not mask identical-token validation.
        p.hops[1].tokenOut = p.hops[1].tokenIn;

        // The repeated-token check runs before
        // HistoricalPoolVerifier.verify().
        reject(p, "Repeated intermediate token");
    }

    function testZeroCapital() public {
        T.Plan memory p = plan();
        p.amountIn = 0;
        reject(p, "Invalid capital");
    }

    function testZeroExpectedOutput() public {
        T.Plan memory p = plan();
        p.expectedAmountOut = 0;
        reject(p, "Invalid expected output");
    }

    function testExpectedOutputAboveInt256() public {
        T.Plan memory p = plan();
        p.expectedAmountOut = uint256(type(int256).max) + 1;

        reject(p, "Invalid expected output");
    }

    function testZeroHopOutput() public {
        T.Plan memory p = plan();
        p.hops[0].expectedAmountOut = 0;
        reject(p, "Invalid hop amounts");
    }

    function testHopOutputAboveInt256() public {
        T.Plan memory p = plan();
        p.hops[0].expectedAmountOut = uint256(type(int256).max) + 1;

        reject(p, "Invalid hop amounts");
    }

    function testZeroMinimumOutput() public {
        T.Plan memory p = plan();
        p.hops[0].minAmountOut = 0;
        reject(p, "Invalid slippage protection");
    }

    function testExcessiveDeadline() public {
        T.Plan memory p = plan();
        p.deadline = block.timestamp + 301;
        reject(p, "Excessive deadline");
    }

    function testMaximumDeadlineAccepted() public view {
        T.Plan memory p = plan();
        p.deadline = block.timestamp + 300;
        validator.validate(p);
    }

    function testCurrentTimestampAccepted() public view {
        T.Plan memory p = plan();
        p.deadline = block.timestamp;
        validator.validate(p);
    }

    function testUnsupportedFeeTier() public {
        T.Plan memory p = plan();
        p.hops[1].fee = 123;
        reject(p, "Unsupported fee tier");
    }

    function testUnexpectedUniswapParameters() public {
        T.Plan memory p = plan();
        p.hops[1].tickSpacing = 50;
        reject(p, "Unexpected Uniswap parameters");
    }

    function testUnexpectedAerodromeParameters() public {
        T.Plan memory p = plan();
        p.hops[0].fee = 100;
        reject(p, "Unexpected Aerodrome parameters");
    }

    function testZeroTickSpacing() public {
        T.Plan memory p = F.slipstreamToAerodrome(block.timestamp + 60);

        p.hops[0].tickSpacing = 0;
        reject(p, "Invalid tick spacing");
    }

    function testNegativeTickSpacing() public {
        T.Plan memory p = F.slipstreamToAerodrome(block.timestamp + 60);

        p.hops[0].tickSpacing = -1;
        reject(p, "Invalid tick spacing");
    }

    function testExcessiveTickSpacing() public {
        T.Plan memory p = F.slipstreamToAerodrome(block.timestamp + 60);

        p.hops[0].tickSpacing = 16384;
        reject(p, "Invalid tick spacing");
    }

    function testUnexpectedSlipstreamParameters() public {
        T.Plan memory p = F.slipstreamToAerodrome(block.timestamp + 60);

        p.hops[0].fee = 100;
        reject(p, "Unexpected Slipstream parameters");
    }

    function testMissingPoolBytecode() public {
        T.Plan memory p = plan();
        p.hops[0].pool = address(0x1234);
        reject(p, "Invalid pool");
    }

    function testMissingFactoryBytecode() public {
        T.Plan memory p = plan();
        p.hops[0].factory = address(0x1234);
        reject(p, "Invalid factory");
    }

    function testPrematureCycle() public {
        T.Plan memory p = plan();
        p.hops[0].tokenOut = p.baseToken;
        reject(p, "Premature cycle");
    }

    function testMinimumAboveQuote() public {
        T.Plan memory p = plan();

        p.hops[0].minAmountOut = p.hops[0].expectedAmountOut + 1;

        reject(p, "Invalid slippage protection");
    }

    function testExactSlippageBoundary() public view {
        T.Plan memory p = plan();

        uint256 expected = p.hops[0].expectedAmountOut;

        p.hops[0].minAmountOut = expected - expected * 50 / 10000;

        validator.validate(p);
    }

    function testBelowSlippageBoundary() public {
        T.Plan memory p = plan();

        uint256 expected = p.hops[0].expectedAmountOut;

        p.hops[0].minAmountOut = expected - expected * 50 / 10000 - 1;

        reject(p, "Invalid slippage protection");
    }

    function testNonzeroHashIsNotCanonicalProof() public view {
        T.Plan memory p = plan();

        p.blockHash = bytes32(uint256(1));

        // Documents the current validator's limitation.
        // Canonical hash verification belongs to the
        // historical replay worker.
        validator.validate(p);
    }
}
