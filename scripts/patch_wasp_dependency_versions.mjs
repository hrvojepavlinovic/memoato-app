import fs from "node:fs";
import path from "node:path";

const repoRoot = process.cwd();

function updatePackage(relativePath, update) {
  const filePath = path.join(repoRoot, relativePath);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Generated Wasp package is missing: ${relativePath}`);
  }
  const pkg = JSON.parse(fs.readFileSync(filePath, "utf8"));
  update(pkg);
  fs.writeFileSync(filePath, `${JSON.stringify(pkg, null, 2)}\n`, "utf8");
}

updatePackage(".wasp/out/sdk/wasp/package.json", (pkg) => {
  pkg.dependencies = {
    ...pkg.dependencies,
    nodemailer: "^10.1.7",
    "react-router-dom": "^7.18.7",
    vitest: "^4.1.12",
    "@vitest/ui": "^4.1.12",
    msw: "^2.15.0",
    zod: "4.6.7",
  };
});

updatePackage(".wasp/build/server/package.json", (pkg) => {
  pkg.dependencies = {
    ...pkg.dependencies,
    morgan: "^1.12.1",
    nodemailer: "^10.1.7",
  };
  pkg.devDependencies = {
    ...pkg.devDependencies,
    nodemon: "^3.1.14",
  };
});

updatePackage(".wasp/build/web-app/package.json", (pkg) => {
  pkg.dependencies = { ...pkg.dependencies, "react-router-dom": "^7.18.7" };
});

// Zod 4 returns defaults without parsing. Preserve the generated boolean
// after upgrading the runtime, including when the env var is absent.
const envPath = path.join(repoRoot, ".wasp/out/sdk/wasp/dist/server/env.js");
const source = fs.readFileSync(envPath, "utf8");
const patched = source.replace(/(\.transform\(\(value\) => value === 'true'\)\s*)\.default\('false'\)/, "$1.default(false)");
if (!/SKIP_EMAIL_VERIFICATION_IN_DEV:[^;]+\.default\(false\)/.test(patched)) {
  throw new Error("Review generated Wasp email verification defaults before upgrading Zod.");
}
fs.writeFileSync(envPath, patched);
console.log("[patch_wasp_dependency_versions] Generated dependencies pinned to patched releases.");
