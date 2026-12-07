import {
    getAddress
} from "viem";

export const SLIPSTREAM_CONFIG = Object.freeze({

    chainId: 8453,

    registry: getAddress(
        "0x5c3f18f06cc09ca1910767a34a20f771039e37c0"
    ),

    factories: [

        {
            name: "initial",

            address: getAddress(
                "0x5e7bb104d84c7cb9b682aac2f3d509f5f406809a"
            )
        },

        {
            name: "second",

            address: getAddress(
                "0xade65c38cd4849adba595a4323a8c7ddfe89716a"
            )
        },

        {
            name: "third",

            address: getAddress(
                "0xf8f2eb4940cfe7d13603dddd87f123820fc061ef"
            )
        }

    ],

    maximumTickSpacings: 64,

    maximumTickSpacing: 16383,

    maximumTokens: 10,

    simulationOnly: true,

    autoExecution: false,

    flashLoans: false

});
