// Preserve source-relative contract lookup when bundling the verification harness.
const result = await Bun.build({
  entrypoints: ["/tmp/fix-0008-real-omp.ts"], target: "bun", outdir: "/tmp/fix-0008-bundle",
  external: ["@oh-my-pi/pi-coding-agent"],
  plugins: [{
    name: "source-origins", setup(builder) {
      builder.onLoad({ filter: /\/(records|contracts)\.ts$/ }, async args => ({
        contents: (await Bun.file(args.path).text()).replaceAll("import.meta.url", JSON.stringify(new URL(`file://${args.path}`).href)), loader: "ts",
      }));
    }
  }],
});
if (!result.success) throw new Error(result.logs.map(String).join("\n"));
console.log(result.outputs.map(output => output.path));
