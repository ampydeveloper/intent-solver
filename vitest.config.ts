import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        environment: "node",

        include: [
            "src/**/*.test.ts",
            "src/**/*.spec.ts"
        ],

        exclude: [
            "**/node_modules/**",
            "**/lib/**",
            "**/out/**",
            "**/cache/**",
            "**/dist/**",
            "**/broadcast/**",
            "**/.git/**",
            "**/coverage/**"
        ],

        globals: false,

        testTimeout: 30000,

        hookTimeout: 30000,

        isolate: true,

        maxWorkers: 4,

        reporters: ["default"]
    }
});
