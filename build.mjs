import esbuild from "esbuild";

await esbuild.build({
  entryPoints: ["src/main.js"],
  bundle: true,
  minify: true,
  format: "esm",
  target: ["es2019"],
  outfile: "public/js/app.js",
  logLevel: "info",
});
console.log("build done");
