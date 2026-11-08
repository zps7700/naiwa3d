import fs from "node:fs";

function dump(file) {
  const b = fs.readFileSync(file);
  const len = b.readUInt32LE(12);
  const j = JSON.parse(b.slice(20, 20 + len).toString());
  const binOffset = 20 + len + 8;
  console.log("== " + file);
  console.log("images:", (j.images || []).map((i) => i.mimeType || i.uri).join(", "));
  for (const [i, img] of (j.images || []).entries()) {
    const bv = j.bufferViews[img.bufferView];
    const start = binOffset + (bv.byteOffset || 0);
    const buf = b.slice(start, start + bv.byteLength);
    if (buf[0] === 0x89 && buf[1] === 0x50) {
      const colorType = buf[25];
      console.log(`  img${i}: PNG colorType=${colorType} ${colorType === 6 ? "RGBA" : colorType === 2 ? "RGB" : colorType === 4 ? "GrayA" : "other"} size=${bv.byteLength}`);
    } else if (buf[0] === 0xff && buf[1] === 0xd8) {
      console.log(`  img${i}: JPEG (no alpha) size=${bv.byteLength}`);
    } else {
      console.log(`  img${i}: unknown magic ${buf.slice(0, 4)}`);
    }
  }
  console.log("materials:", (j.materials || []).map((m) => ({
    name: m.name,
    alphaMode: m.alphaMode || "OPAQUE",
    doubleSided: !!m.doubleSided,
    ext: Object.keys(m.extensions || {}),
  })));
}

dump("src/characters/assets/milkfrog.glb");
dump("src/enemies/assets/lulu.glb");
