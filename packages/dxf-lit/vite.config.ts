import { defineConfig } from "vitest/config";
import dts from "vite-plugin-dts";
import path from "path";

// rollupTypes keeps only what the entry exports, so `declare global` (HTMLElementTagNameMap) is lost.
// The entry's .d.ts is written twice: remember the block the first time, put it back after the rollup.
let globalTypes = "";
function keepGlobalTypes(filePath: string, content: string) {
  if (path.basename(filePath) !== "index.d.ts") return;
  const block = content.match(/^declare global \{[\s\S]*?^\}/m)?.[0];
  if (block) globalTypes = block;
  else if (globalTypes) return { content: `${content}\n${globalTypes}\n` };
}

export default defineConfig({
  plugins: [
    dts({
      tsconfigPath: "./tsconfig.build.json",
      outDir: "dist",
      rollupTypes: true,
      beforeWriteFile: keepGlobalTypes,
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  publicDir: false,
  build: {
    lib: {
      entry: {
        index: path.resolve(__dirname, "src/index.ts"),
      },
      formats: ["es"],
      fileName: (format, entryName) => `dxf-lit-${entryName}.${format}.js`,
    },
    rollupOptions: {
      external: ["lit", /^lit\//, /^@lit\//, /^three/, /^dxf-render/, /^dxf-interaction/],
    },
    sourcemap: false,
  },
  test: {
    include: ["src/**/__tests__/**/*.test.ts"],
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
  },
});
