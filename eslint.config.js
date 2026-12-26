import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "node_modules"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // Keep the pure core free of browser APIs so it stays easy to test.
    files: ["src/core/**/*.ts"],
    rules: {
      "no-restricted-globals": [
        "error",
        "chrome",
        "window",
        "document",
        "localStorage",
        "fetch",
      ],
    },
  },
);
