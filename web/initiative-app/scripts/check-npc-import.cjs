const fs = require("fs");
const ts = require("typescript");
// Diagnostic CLI for a native JSON definition, without modifying stored data.
require.extensions[".ts"] = (mod, file) => mod._compile(
  ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
  }).outputText, file
);
const source = JSON.parse(fs.readFileSync(process.argv[2], "utf8").replace(/^\uFEFF/, ""));
const block = require("../client/Importers/CardenveilNpcImporter.ts").NpcToStatBlock(source);
console.log(JSON.stringify({ name: block.Name, hp: block.HP.Value,
  capacities: block.Cardenveil.abilities.length, warnings: block.Cardenveil.npcWarnings }, null, 2));
