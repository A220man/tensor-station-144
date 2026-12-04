#!/usr/bin/env node
/**
 * Tests for unlisted-plugin detection (issue #531).
 * A plugin directory present on disk but absent from marketplace.json must be reported.
 * Uses synthetic temp fixtures only; the real repo is never mutated.
 */
import fs from "fs";
import os from "os";
import path from "path";
import { findUnlistedPlugins } from "../scripts/validate-plugins.mjs";

let passed = 0;
let failed = 0;
function check(name, cond, detail) {
  if (cond) { console.log("✓ " + name); passed++; }
  else { console.log("✗ " + name + (detail ? "  " + detail : "")); failed++; }
}

function writePlugin(root, dirName, manifest) {
  const dir = path.join(root, dirName);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "plugin.json"), JSON.stringify(manifest));
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "unlisted-"));
try {
  // Listed plugin
  writePlugin(tmp, "alpha", { name: "alpha", version: "1.0.0", description: "listed" });
  // Unlisted plugin
  writePlugin(tmp, "beta", { name: "beta", version: "1.0.0", description: "unlisted" });
  // Nested unlisted plugin
  writePlugin(tmp, "nested/gamma", { name: "gamma", version: "1.0.0", description: "nested unlisted" });

  const marketplace = { plugins: [{ name: "alpha" }] };

  const unlisted = findUnlistedPlugins(tmp, marketplace);
  const names = unlisted.map(u => u.name).sort();

  check("detects exactly the unlisted plugins", JSON.stringify(names) === JSON.stringify(["beta", "gamma"]), JSON.stringify(names));
  check("does not flag listed plugin", !names.includes("alpha"));
  check("reports relative manifest path for beta", unlisted.some(u => u.name === "beta" && u.path === path.join("beta", "plugin.json")));
  check("reports relative manifest path for nested gamma", unlisted.some(u => u.name === "gamma" && u.path === path.join("nested", "gamma", "plugin.json")));

  // No marketplace -> nothing to compare against
  check("no marketplace yields no unlisted", findUnlistedPlugins(tmp, null).length === 0);
  // Empty marketplace -> all plugins unlisted
  check("empty marketplace flags all", findUnlistedPlugins(tmp, { plugins: [] }).length === 3);
  // Malformed JSON is skipped, not crashed on
  fs.mkdirSync(path.join(tmp, "broken"), { recursive: true });
  fs.writeFileSync(path.join(tmp, "broken", "plugin.json"), "{ not json");
  check("malformed manifest skipped without throw", (() => { try { findUnlistedPlugins(tmp, marketplace); return true; } catch { return false; } })());
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log("\nUnlisted-plugin tests: " + passed + " passed, " + failed + " failed");
process.exit(failed === 0 ? 0 : 1);
