// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {MultiProtocolTypes as T} from "./MultiProtocolTypes.sol";

library PoolStateFingerprint {
    error PoolStateReadFailed(address pool, bytes4 selector);

    error InvalidPoolState(address pool, bytes4 selector);

    function readState(address pool, bytes4 selector, uint256 expectedLength) internal view returns (bytes32) {
        (bool success, bytes memory data) = pool.staticcall(abi.encodeWithSelector(selector));

        if (!success) {
            revert PoolStateReadFailed(pool, selector);
        }

        if (data.length != expectedLength) {
            revert InvalidPoolState(pool, selector);
        }

        return keccak256(data);
    }

    function fingerprint(T.Hop memory hop) internal view returns (bytes32) {
        require(hop.pool.code.length > 0, "Pool has no code");

        if (hop.protocol == T.Protocol.AERODROME) {
            return keccak256(
                abi.encode(
                    hop.pool,
                    hop.pool.codehash,
                    hop.pool.balance,
                    readState(hop.pool, bytes4(keccak256("getReserves()")), 96)
                )
            );
        }

        require(hop.protocol == T.Protocol.UNISWAP_V3 || hop.protocol == T.Protocol.SLIPSTREAM, "Unsupported protocol");

        uint256 slot0Length = hop.protocol == T.Protocol.UNISWAP_V3 ? 224 : 192;

        return keccak256(
            abi.encode(
                hop.pool,
                hop.pool.codehash,
                hop.pool.balance,
                readState(hop.pool, bytes4(keccak256("slot0()")), slot0Length),
                readState(hop.pool, bytes4(keccak256("liquidity()")), 32),
                readState(hop.pool, bytes4(keccak256("feeGrowthGlobal0X128()")), 32),
                readState(hop.pool, bytes4(keccak256("feeGrowthGlobal1X128()")), 32)
            )
        );
    }
}
