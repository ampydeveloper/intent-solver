// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {MultiProtocolAdversarialRouterTest} from "./MultiProtocolAdversarialRouter.t.sol";

import {MultiProtocolTypes as T} from "./helpers/multiprotocol/MultiProtocolTypes.sol";

import {ExtendedHistoricalFixtures as F} from "./helpers/multiprotocol/ExtendedHistoricalFixtures.sol";

import {AdversarialMultiProtocolRouter as M} from "./mocks/AdversarialMultiProtocolRouter.sol";

contract MultiProtocolAdversarialFuzzTest is MultiProtocolAdversarialRouterTest {
    function selectPlan(uint256 seed) internal view returns (T.Plan memory) {
        uint256 choice = seed % 7;

        if (choice == 0) {
            return F.aerodromeToSlipstream(deadline());
        }

        if (choice == 1) {
            return F.aerodromeToUniswap(deadline());
        }

        if (choice == 2) {
            return F.slipstreamToAerodrome(deadline());
        }

        if (choice == 3) {
            return F.slipstreamUniswapAerodrome(deadline());
        }

        if (choice == 4) {
            return F.uniswapToAerodrome(deadline());
        }

        if (choice == 5) {
            return F.uniswapAerodromeSlipstream(deadline());
        }

        return F.uniswapToSlipstream(deadline());
    }

    function selectTriangle(uint256 seed) internal view returns (T.Plan memory) {
        if (seed % 2 == 0) {
            return F.slipstreamUniswapAerodrome(deadline());
        }

        return F.uniswapAerodromeSlipstream(deadline());
    }

    function partialMode(uint256 seed) internal pure returns (M.Mode) {
        uint256 choice = seed % 3;

        if (choice == 0) {
            return M.Mode.HALF_INPUT;
        }

        if (choice == 1) {
            return M.Mode.ZERO_INPUT;
        }

        return M.Mode.ONE_UNIT_SHORT;
    }

    function outputMode(uint256 seed) internal pure returns (M.Mode) {
        uint256 choice = seed % 3;

        if (choice == 0) {
            return M.Mode.NO_OUTPUT;
        }

        if (choice == 1) {
            return M.Mode.OVERREPORT_OUTPUT;
        }

        return M.Mode.UNDERREPORT_OUTPUT;
    }

    function partialReason(T.Hop memory h) internal pure returns (string memory) {
        if (h.protocol == T.Protocol.SLIPSTREAM) {
            return "Incomplete input consumption";
        }

        return "Unexpected input spent";
    }

    function minimumReason(T.Hop memory h) internal pure returns (string memory) {
        if (h.protocol == T.Protocol.SLIPSTREAM) {
            return "Insufficient output";
        }

        return "Insufficient swap output";
    }

    function testFuzzPartialConsumption(uint256 routeSeed, uint256 hopSeed, uint256 modeSeed) public {
        T.Plan memory p = selectPlan(routeSeed);

        uint256 index = hopSeed % p.hops.length;

        reject(p, index, partialMode(modeSeed), partialReason(p.hops[index]));
    }

    function testFuzzFalseOutput(uint256 routeSeed, uint256 hopSeed, uint256 modeSeed) public {
        T.Plan memory p = selectPlan(routeSeed);

        uint256 index = hopSeed % p.hops.length;

        reject(p, index, outputMode(modeSeed), "Router output mismatch");
    }

    function testFuzzBelowMinimum(uint256 routeSeed, uint256 hopSeed) public {
        T.Plan memory p = selectPlan(routeSeed);

        uint256 index = hopSeed % p.hops.length;

        reject(p, index, M.Mode.BELOW_MINIMUM, minimumReason(p.hops[index]));
    }

    function testFuzzForcedRevert(uint256 routeSeed, uint256 hopSeed) public {
        T.Plan memory p = selectPlan(routeSeed);

        uint256 index = hopSeed % p.hops.length;

        reject(p, index, M.Mode.FORCED_REVERT, "Forced router failure");
    }

    function testFuzzSecondHopRollback(uint256 routeSeed, uint256 modeSeed) public {
        T.Plan memory p = selectPlan(routeSeed);

        reject(p, 1, partialMode(modeSeed), partialReason(p.hops[1]));
    }

    function testFuzzThirdHopRollback(uint256 routeSeed, uint256 modeSeed) public {
        T.Plan memory p = selectTriangle(routeSeed);

        reject(p, 2, outputMode(modeSeed), "Router output mismatch");
    }

    function testFuzzNormalExecution(uint256 routeSeed, uint256 hopSeed) public {
        T.Plan memory p = selectPlan(routeSeed);

        uint256 index = hopSeed % p.hops.length;

        verifyNormal(p, index);
    }

    function testFuzzRetryAfterFailure(uint256 routeSeed, uint256 hopSeed) public {
        T.Plan memory p = selectPlan(routeSeed);

        uint256 index = hopSeed % p.hops.length;

        verifyRetryAfterFailure(p, index);
    }

    function testFuzzAerodromeMalformed(uint256 routeSeed) public {
        T.Plan memory p;

        uint256 index;

        if (routeSeed % 3 == 0) {
            p = F.aerodromeToUniswap(deadline());

            index = 0;
        } else if (routeSeed % 3 == 1) {
            p = F.uniswapAerodromeSlipstream(deadline());

            index = 1;
        } else {
            p = F.slipstreamUniswapAerodrome(deadline());

            index = 2;
        }

        reject(p, index, M.Mode.MALFORMED_RESPONSE, "Invalid router response");
    }
}
