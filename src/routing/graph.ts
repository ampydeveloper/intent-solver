
import { TOKENS } from "../tokens";
import type { Token } from "../tokens";

import type {
    DexName,
    Route,
    RouteHop
} from "./types";

import { CONFIG } from "./config";

const DEXES: DexName[] = [
    "Uniswap V3",
    "Aerodrome"
];

function tokenKey(token: Token): string {
    return token.address.toLowerCase();
}

export class LiquidityGraph {

    private tokens: Token[] =
        Object.values(TOKENS);

    private adjacency =
        new Map<string, RouteHop[]>();

    constructor() {
        this.build();
    }

    private build(): void {

        for (const from of this.tokens) {

            const edges: RouteHop[] = [];

            for (const to of this.tokens) {

                if (
                    tokenKey(from) === tokenKey(to)
                ) {
                    continue;
                }

                for (const dex of DEXES) {

                    edges.push({
                        dex,
                        tokenIn: from,
                        tokenOut: to
                    });
                }
            }

            this.adjacency.set(
                tokenKey(from),
                edges
            );
        }
    }

    findRoutes(
        tokenIn: Token,
        tokenOut: Token,
        maxHops = CONFIG.maxHops
    ): Route[] {

        const routes: Route[] = [];

        const hopLimit = CONFIG.multiHop
            ? maxHops
            : 1;

        const target = tokenKey(tokenOut);

        const visited = new Set<string>([
            tokenKey(tokenIn)
        ]);

        const search = (
            current: Token,
            hops: RouteHop[]
        ) => {

            if (
                tokenKey(current) === target &&
                hops.length > 0
            ) {

                const id = hops.map(hop =>
                    `${hop.tokenIn.symbol}` +
                    `-${hop.dex}-` +
                    `${hop.tokenOut.symbol}`
                ).join("|");

                routes.push({
                    id,
                    hops: [...hops]
                });

                return;
            }

            if (hops.length >= hopLimit) {
                return;
            }

            const edges =
                this.adjacency.get(
                    tokenKey(current)
                ) || [];

            for (const edge of edges) {

                const next = tokenKey(
                    edge.tokenOut
                );

                if (visited.has(next)) {
                    continue;
                }

                visited.add(next);
                hops.push(edge);

                search(
                    edge.tokenOut,
                    hops
                );

                hops.pop();
                visited.delete(next);
            }
        };

        search(tokenIn, []);

        return routes;
    }
}

export const liquidityGraph =
    new LiquidityGraph();
