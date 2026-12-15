// Both web surfaces use one authored SVG. Run after installing the public site's dependencies.
import { createRequire } from "node:module";
import { readFile, writeFile } from "node:fs/promises";
const root = new URL("../", import.meta.url);
const sharp = createRequire(new URL("apps/memoato-site/package.json", root))(
  "sharp",
);
const svg = await readFile(new URL("src/assets/logo.svg", root));
const both = (file, bytes) =>
  Promise.all(
    ["public/", "apps/memoato-site/public/"].map((dir) =>
      writeFile(new URL(dir + file, root), bytes),
    ),
  );
const mark = (size) =>
  sharp(svg, { density: 920 }).resize(size, size).png().toBuffer();
await both("mark.svg", svg);
await both("logo.png", await mark(256));
for (const size of [192, 512]) {
  await both("android-chrome-" + size + "x" + size + ".png", await mark(size));
}
for (const size of [180, 192, 512]) {
  const name =
    size === 180
      ? "apple-touch-icon.png"
      : "android-chrome-maskable-" + size + "x" + size + ".png";
  await both(
    name,
    await sharp({
      create: { width: size, height: size, channels: 3, background: "#f8f9ff" },
    })
      .composite([
        { input: await mark(Math.round(size * 0.74)), gravity: "center" },
      ])
      .png()
      .toBuffer(),
  );
}
const sizes = [16, 32, 48];
const pngs = await Promise.all(sizes.map(mark));
const header = Buffer.alloc(6 + sizes.length * 16);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
for (const [i, size] of sizes.entries()) {
  const start = 6 + i * 16;
  header[start] = header[start + 1] = size;
  header.writeUInt16LE(1, start + 4);
  header.writeUInt16LE(32, start + 6);
  header.writeUInt32LE(pngs[i].length, start + 8);
  header.writeUInt32LE(offset, start + 12);
  offset += pngs[i].length;
  if (size <= 32) await both("favicon-" + size + "x" + size + ".png", pngs[i]);
}
await both("favicon.ico", Buffer.concat([header, ...pngs]));
