import esbuild from "esbuild";

const production = process.argv[2] === "production";

/** @type {esbuild.BuildOptions} */
const options = {
  entryPoints: ["src/main.ts"],
  bundle: true,
  format: "cjs",
  target: "es2021",
  platform: "browser",
  mainFields: ["browser", "module", "import"],
  outfile: "main.js",
  minify: production,
  sourcemap: production ? false : "inline",
  sourcesContent: !production,
  logLevel: "info",
  logLimit: 0,
  external: [
    "obsidian",
    "electron",
    "@codemirror/autocomplete",
    "@codemirror/collab",
    "@codemirror/commands",
    "@codemirror/language",
    "@codemirror/lint",
    "@codemirror/search",
    "@codemirror/state",
    "@codemirror/view",
    "@lezer/common",
    "@lezer/highlight",
    "@lezer/lr",
  ],
};

try {
  if (production) {
    await esbuild.build(options);
  } else {
    const context = await esbuild.context(options);
    await context.watch();
  }
} catch {
  // esbuild reports the build failure through its logger and exit code.
  process.exitCode = 1;
}
