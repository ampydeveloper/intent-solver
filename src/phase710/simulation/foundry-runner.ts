import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const exec = promisify(execFile);

interface FoundryError extends Error {
    stdout?: string;
    stderr?: string;
    code?: number | string;
    signal?: string;
    killed?: boolean;
}

export interface FoundryRunInput {
    args: string[];
    env: NodeJS.ProcessEnv;
    timeoutMs: number;
    logPath: string;
}

function redact(value: string): string {

    let result = value;

    for (const [key, secret] of Object.entries(process.env)) {

        if (
            secret &&
            secret.length >= 8 &&
            /RPC_URL|DATABASE_URL|PRIVATE_KEY|API_KEY|PASSWORD|SECRET|TOKEN/i.test(key)
        ) {
            result = result.split(secret).join("[REDACTED]");
        }
    }

    return result;
}

export async function runFoundry(
    input: FoundryRunInput
) {

    const logPath = resolve(input.logPath);

    await mkdir(dirname(logPath), {
        recursive: true
    });

    try {

        const { stdout, stderr } = await exec(
            "forge",
            input.args,
            {
                cwd: resolve("contracts"),
                timeout: input.timeoutMs,
                maxBuffer: 16 * 1024 * 1024,
                env: input.env
            }
        );

        const output = redact(
            stdout + "\n" + stderr
        );

        await writeFile(logPath, output, {
            mode: 0o600
        });

        return {
            success: true,
            output,
            logPath,
            error: null
        };

    } catch (error) {

        const e = error as FoundryError;

        const output = redact([
            "FOUNDRY EXECUTION FAILED",
            "Exit code: " + String(e.code),
            "Signal: " + String(e.signal),
            "Killed: " + String(e.killed),
            "",
            "STDOUT:",
            e.stdout ?? "",
            "",
            "STDERR:",
            e.stderr ?? "",
            "",
            "ERROR:",
            e.message
        ].join("\n"));

        await writeFile(logPath, output, {
            mode: 0o600
        });

        return {
            success: false,
            output,
            logPath,
            error: redact(
                e.message.split("\n")[0]
            )
        };
    }
}
