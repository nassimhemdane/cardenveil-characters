const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const source = path.join(
  root,
  "node_modules",
  "@fortawesome",
  "fontawesome-free",
  "webfonts"
);
const target = path.join(root, "public", "webfonts");

fs.mkdirSync(target, { recursive: true });
fs.cpSync(source, target, { recursive: true });
