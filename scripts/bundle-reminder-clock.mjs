import { build } from "esbuild";

await build({
  entryPoints: ["functions/reminder-clock.ts"],
  bundle: true, platform: "node", format: "esm", target: "node24",
  outfile: ".database-migration/reminder-clock/index.mjs",
});
