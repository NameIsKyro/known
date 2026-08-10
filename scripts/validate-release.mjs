import { existsSync, readFileSync, statSync } from "node:fs";

const manifest = JSON.parse(readFileSync("manifest.json", "utf8"));
const packageJson = JSON.parse(readFileSync("package.json", "utf8"));
const versions = JSON.parse(readFileSync("versions.json", "utf8"));
const errors = [];

if (!/^\d+\.\d+\.\d+$/.test(manifest.version)) errors.push("manifest version must use x.y.z semantic versioning");
if (manifest.version !== packageJson.version) errors.push("manifest.json and package.json versions differ");
if (versions[manifest.version] !== manifest.minAppVersion) errors.push("versions.json is missing the current version/minimum app mapping");
if (!/^[a-z0-9-]+$/.test(manifest.id) || manifest.id.includes("obsidian")) errors.push("plugin id must be lowercase kebab-case and cannot contain obsidian");
if (/\bplugin\b/i.test(manifest.name)) errors.push("plugin name cannot contain the word plugin");
if (manifest.isDesktopOnly !== false) errors.push("Known is expected to support desktop and mobile");

for (const asset of ["main.js", "manifest.json", "styles.css", "README.md", "LICENSE", "CHANGELOG.md", "DEVELOPMENT.md"]) {
  if (!existsSync(asset) || statSync(asset).size === 0) errors.push(`${asset} is missing or empty`);
}

if (existsSync("main.js")) {
  const bundle = readFileSync("main.js", "utf8");
  const imports = [...bundle.matchAll(/require\(["']([^"']+)["']\)/g)].map((match) => match[1]);
  const unexpected = imports.filter((dependency) => dependency !== "obsidian");
  if (unexpected.length) errors.push(`bundle contains unexpected runtime imports: ${[...new Set(unexpected)].join(", ")}`);
}

if (process.env.GITHUB_REF_TYPE === "tag" && process.env.GITHUB_REF_NAME !== manifest.version) {
  errors.push(`Git tag ${process.env.GITHUB_REF_NAME} must exactly match manifest version ${manifest.version}`);
}

if (errors.length) {
  for (const error of errors) process.stderr.write(`ERROR: ${error}\n`);
  process.exit(1);
}

process.stdout.write(`Known ${manifest.version} release assets are valid.\n`);
