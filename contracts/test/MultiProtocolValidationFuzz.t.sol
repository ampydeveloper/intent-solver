// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {AdvancedMultiProtocolValidationTest} from "./AdvancedMultiProtocolValidation.t.sol";

import {MultiProtocolTypes as T} from "./helpers/multiprotocol/MultiProtocolTypes.sol";

contract MultiProtocolValidationFuzzTest is AdvancedMultiProtocolValidationTest {
    uint256 internal constant MAX_CAPITAL = 10_000_000000;

    uint256 internal constant MAX_SIGNED = uint256(type(int256).max);

    function testFuzzValidCapital(uint256 rawCapital) public {
        uint256 capital = bound(rawCapital, 1, MAX_CAPITAL);

        T.Plan memory p = plan();

        p.amountIn = capital;
        p.hops[0].expectedAmountIn = capital;

        validator.validate(p);
    }

    function testFuzzExcessiveCapital(uint256 rawCapital) public {
        uint256 capital = bound(rawCapital, MAX_CAPITAL + 1, type(uint256).max);

        T.Plan memory p = plan();

        p.amountIn = capital;
        p.hops[0].expectedAmountIn = capital;

        reject(p, "Invalid capital");
    }

    function testFuzzValidSlippage(uint256 rawOutput, uint256 rawDiscount) public {
        uint256 output = bound(rawOutput, 1, MAX_SIGNED);

        uint256 maximumDiscount = output / 200;

        uint256 discount = bound(rawDiscount, 0, maximumDiscount);

        T.Plan memory p = plan();

        p.hops[1].expectedAmountOut = output;
        p.hops[1].minAmountOut = output - discount;

        p.expectedAmountOut = output;

        validator.validate(p);
    }

    function testFuzzExcessiveSlippage(uint256 rawOutput) public {
        uint256 output = bound(rawOutput, 200, MAX_SIGNED);

        uint256 minimumAllowed = output - output / 200;

        T.Plan memory p = plan();

        p.hops[1].expectedAmountOut = output;
        p.hops[1].minAmountOut = minimumAllowed - 1;

        p.expectedAmountOut = output;

        reject(p, "Invalid slippage protection");
    }

    function testFuzzMinimumAboveQuote(uint256 rawOutput) public {
        uint256 output = bound(rawOutput, 1, MAX_SIGNED);

        T.Plan memory p = plan();

        p.hops[1].expectedAmountOut = output;
        p.hops[1].minAmountOut = output + 1;

        p.expectedAmountOut = output;

        reject(p, "Invalid slippage protection");
    }

    function testFuzzOutputAboveSignedLimit(uint256 rawOutput) public {
        uint256 output = bound(rawOutput, MAX_SIGNED + 1, type(uint256).max);

        T.Plan memory p = plan();

        p.expectedAmountOut = output;

        reject(p, "Invalid expected output");
    }

    function testFuzzValidDeadline(uint256 rawSeconds) public {
        uint256 secondsAhead = bound(rawSeconds, 0, 300);

        T.Plan memory p = plan();

        p.deadline = block.timestamp + secondsAhead;

        validator.validate(p);
    }

    function testFuzzExcessiveDeadline(uint256 rawSeconds) public {
        uint256 secondsAhead = bound(rawSeconds, 301, 365 days);

        T.Plan memory p = plan();

        p.deadline = block.timestamp + secondsAhead;

        reject(p, "Excessive deadline");
    }

    function testFuzzDisconnectedInput(uint256 rawInput) public {
        T.Plan memory p = plan();

        uint256 input = bound(rawInput, 1, MAX_SIGNED);

        if (input == p.hops[1].expectedAmountIn) {
            input += 1;
        }

        p.hops[1].expectedAmountIn = input;

        reject(p, "Disconnected quoted amounts");
    }

    function testFuzzInvalidHopCount(uint8 rawCount) public {
        uint256 count = bound(uint256(rawCount), 4, 32);

        T.Plan memory p = plan();

        p.hops = new T.Hop[](count);

        reject(p, "Invalid hop count");
    }
}
