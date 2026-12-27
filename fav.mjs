// make-favicons.mjs — run once from repo root: node make-favicons.mjs
import { writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";

const dir = "frontend/public";
mkdirSync(dir, { recursive: true });

// ---- tiny PNG encoder (RGBA, no external deps) ----
const crcTable = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        t[n] = c >>> 0;
    }
    return t;
})();
const crc32 = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
};
function encodePng(width, height, rgba) {
    const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
    const raw = Buffer.alloc((width * 4 + 1) * height);
    for (let y = 0; y < height; y++) {
        raw[y * (width * 4 + 1)] = 0;
        rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
    }
    return Buffer.concat([
        sig,
        chunk("IHDR", ihdr),
        chunk("IDAT", deflateSync(raw)),
        chunk("IEND", Buffer.alloc(0)),
    ]);
}

// ---- draw the Chalk mark ----
const RED = [0xc6, 0x1f, 0x3c, 0xff];
const WHITE = [0xff, 0xff, 0xff, 0xff];
const CLEAR = [0, 0, 0, 0];

function drawMark(size) {
    const buf = Buffer.alloc(size * size * 4);
    const set = (x, y, c) => { if (x < 0 || y < 0 || x >= size || y >= size) return; buf.set(c, (y * size + x) * 4); };
    // rounded-square tile
    const r = Math.round(size * 0.16);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        let inside = true;
        if (x < r && y < r) inside = (x - r) ** 2 + (y - r) ** 2 <= r * r;
        else if (x >= size - r && y < r) inside = (x - (size - 1 - r)) ** 2 + (y - r) ** 2 <= r * r;
        else if (x < r && y >= size - r) inside = (x - r) ** 2 + (y - (size - 1 - r)) ** 2 <= r * r;
        else if (x >= size - r && y >= size - r) inside = (x - (size - 1 - r)) ** 2 + (y - (size - 1 - r)) ** 2 <= r * r;
        if (inside) set(x, y, RED);
    }
    // # cutout (two vertical bars, two horizontal bars) in the middle 70%
    const u = size / 48;
    const bars = [
        [17, 10, 4.2, 22], [27, 10, 4.2, 22],
        [11, 15.5, 26, 4.2], [11, 23.5, 26, 4.2],
    ];
    for (const [bx, by, bw, bh] of bars) {
        const x0 = Math.round(bx * u), y0 = Math.round(by * u);
        const x1 = Math.round((bx + bw) * u), y1 = Math.round((by + bh) * u);
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) set(x, y, WHITE);
    }
    return buf;
}

// ---- ICO container around a PNG (valid, all modern browsers) ----
function icoFromPng(png, size) {
    const header = Buffer.alloc(6);
    header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(1, 4);
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0; entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(6 + 16, 12);
    return Buffer.concat([header, entry, png]);
}

for (const [name, size] of [
    ["favicon.ico", 64],
    ["icon-192.png", 192],
    ["icon-512.png", 512],
    ["apple-touch-icon.png", 180],
    ["logo-192.png", 192],
]) {
    const png = encodePng(size, size, drawMark(size));
    writeFileSync(`${dir}/${name}`, name.endsWith(".ico") ? icoFromPng(png, size) : png);
    console.log("wrote", `${dir}/${name}`);
}