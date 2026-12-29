import { defineConfig } from "vite";
import { extensionPackages } from "./tools/build.mjs";

export default defineConfig({
    publicDir: false,
    plugins: [extensionPackages],
    test: {
        include: ["tests/**/*.test.{js,ts}"],
    },
});
