
import type {
    NormalizedOrder
} from "./types";

export class OrderCache {

    private orders =
        new Map<string, NormalizedOrder>();

    upsert(order: NormalizedOrder): void {

        this.orders.set(
            order.id.toLowerCase(),
            order
        );
    }

    get(id: string): NormalizedOrder | undefined {

        return this.orders.get(
            id.toLowerCase()
        );
    }

    remove(id: string): void {

        this.orders.delete(
            id.toLowerCase()
        );
    }

    getActiveOrders(): NormalizedOrder[] {

        this.cleanup();

        return Array.from(
            this.orders.values()
        );
    }

    cleanup(): void {

        const now = Math.floor(
            Date.now() / 1000
        );

        for (const [id, order] of this.orders) {

            if (order.deadline <= now) {
                this.orders.delete(id);
            }
        }
    }

    size(): number {

        return this.orders.size;
    }

    clear(): void {

        this.orders.clear();
    }
}

export const orderCache = new OrderCache();
