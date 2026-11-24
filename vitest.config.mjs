import { fileURLToPath } from "node:url";

export default {
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    restoreMocks: true,
    alias: {
      obsidian: fileURLToPath(
        new URL("./tests/mocks/obsidian.ts", import.meta.url),
      ),
    },
  },
};
