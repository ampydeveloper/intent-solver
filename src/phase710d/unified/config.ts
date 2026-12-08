import { getAddress } from "viem";

export const UNIFIED_CONFIG = Object.freeze({

    chainId: 8453,

    uniswap: {

        factory: getAddress(
            "0x33128a8fc17869897dce68ed026d694621f6fdfd"
        ),

        quoter: getAddress(
            "0x3d4e44eb1374240ce5f1b871ab261cd16335b76a"
        ),

        feeTiers: [100, 500, 3000, 10000]

    },

    aerodrome: {

        factory: getAddress(
            "0x420dd381b31aef6683db6b902084cb0ffec e40da"
                .replace(/\s/g, "")
        ),

        router: getAddress(
            "0xcf77a3ba9a5ca399b7c97c74d54e5b1beb874e43"
        ),

        stableModes: [false, true]

    },

    maximumHops: 3,

    maximumRoutes: 50000,

    simulationOnly: true,

    autoExecution: false,

    flashLoans: false

});
