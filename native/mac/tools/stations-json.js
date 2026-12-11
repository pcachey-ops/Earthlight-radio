// Prints engine/stations.js's station list as JSON for the Mac apps: node stations-json.js <repo root>
const fs = require("fs"), path = require("path"), vm = require("vm");
const root = process.argv[2] || ".";
const src = fs.readFileSync(path.join(root, "engine/stations.js"), "utf8");
const window = {};
const ctx = { window, URLSearchParams, location: { search: "", pathname: "/", protocol: "file:" },
  navigator: {}, document: { getElementById: () => true, readyState: "complete" }, addEventListener() {} };
vm.runInNewContext(src, ctx);
const list = (window.EARTHLIGHT_STATIONS || []).map(s => ({ id: s.id, name: s.name, path: s.path, line: s.line }));
if (!list.length) { console.error("no stations found"); process.exit(1); }
process.stdout.write(JSON.stringify(list, null, 1) + "\n");
