// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ISlipstreamRouter} from "./ISlipstreamRouter.sol";

library SlipstreamRouterRegistry {
    address internal constant WETH = 0x4200000000000000000000000000000000000006;

    address internal constant INITIAL_FACTORY = 0x5e7BB104d84c7CB9B682AaC2F3d509f5F406809A;

    address internal constant SECOND_FACTORY = 0xaDe65c38CD4849aDBA595a4323a8C7DdfE89716a;

    address internal constant THIRD_FACTORY = 0xf8f2eB4940CFE7d13603DDDD87f123820Fc061Ef;

    address internal constant INITIAL_ROUTER = 0xBE6D8f0d05cC4be24d5167a3eF062215bE6D18a5;

    address internal constant SECOND_ROUTER = 0xcbBb8035cAc7D4B3Ca7aBb74cF7BdF900215Ce0D;

    address internal constant THIRD_ROUTER = 0x698Cb2b6dd822994581fEa6eA4Fc755d1363A92F;

    function routerFor(address factory) internal pure returns (address) {
        if (factory == INITIAL_FACTORY) {
            return INITIAL_ROUTER;
        }

        if (factory == SECOND_FACTORY) {
            return SECOND_ROUTER;
        }

        if (factory == THIRD_FACTORY) {
            return THIRD_ROUTER;
        }

        revert("Unsupported Slipstream factory");
    }

    function verifiedRouter(address factory) internal view returns (address router) {
        require(block.chainid == 8453, "Wrong chain");

        router = routerFor(factory);

        require(factory.code.length > 0, "Missing factory bytecode");

        require(router.code.length > 0, "Missing router bytecode");

        require(ISlipstreamRouter(router).factory() == factory, "Router factory mismatch");

        require(ISlipstreamRouter(router).WETH9() == WETH, "Router WETH mismatch");
    }
}
