export interface RetryOptions {

    attempts?: number;

    initialDelayMs?: number;

    maximumDelayMs?: number;

}

export function safeError(error: unknown): string {

    let message =
        error instanceof Error
            ? error.message
            : String(error);

    for (const [key, value] of Object.entries(process.env)) {

        if (
            value &&
            value.length >= 8 &&
            /RPC_URL|API_KEY|PASSWORD|PRIVATE_KEY|SECRET|TOKEN|DATABASE_URL/i.test(key)
        ) {
            message = message
                .split(value)
                .join("[REDACTED]");
        }
    }

    return message
        .replace(/https?:\/\/[^\s"'<>]+/gi, "[REDACTED_URL]")
        .slice(0, 3000);
}

export function isRetryable(error: unknown): boolean {

    const message = safeError(error);

    return /429|502|503|504|rate limit|too many requests|timeout|timed out|ECONNRESET|ETIMEDOUT|temporarily unavailable|socket hang up/i
        .test(message);
}

function sleep(ms: number): Promise<void> {

    return new Promise(resolve => {
        setTimeout(resolve, ms);
    });
}

export async function withRpcRetry<T>(

    operation: () => Promise<T>,

    options: RetryOptions = {}

): Promise<T> {

    const attempts = options.attempts ?? 3;

    const initialDelay = options.initialDelayMs ?? 500;

    const maximumDelay = options.maximumDelayMs ?? 5000;

    if (
        !Number.isInteger(attempts) ||
        attempts < 1 ||
        attempts > 5
    ) {
        throw new Error("Invalid retry attempts");
    }

    if (
        !Number.isFinite(initialDelay) ||
        !Number.isFinite(maximumDelay) ||
        initialDelay < 0 ||
        maximumDelay < initialDelay ||
        maximumDelay > 30000
    ) {
        throw new Error("Invalid retry delay");
    }

    for (let attempt = 1; attempt <= attempts; attempt++) {

        try {

            return await operation();

        } catch (error) {

            if (
                attempt === attempts ||
                !isRetryable(error)
            ) {
                throw error;
            }

            const delay = Math.min(

                initialDelay * 2 ** (attempt - 1),

                maximumDelay

            );

            console.warn(
                `Transient RPC failure; retry ${attempt}/${attempts - 1}`
            );

            await sleep(delay);
        }
    }

    throw new Error("Retry exhausted");
}
