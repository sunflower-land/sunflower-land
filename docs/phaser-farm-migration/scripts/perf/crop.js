// node crop.js out.png x y w h scale in1.png in2.png ... -> side by side, NEAREST upscaled (picture-check helper)
const fs = require("fs");
const { PNG } = require("pngjs");
const [out, x, y, w, h, k, ...ins] = process.argv.slice(2);
const X = +x,
  Y = +y,
  W = +w,
  H = +h,
  K = +k;
const imgs = ins.map((f) => PNG.sync.read(fs.readFileSync(f)));
const o = new PNG({
  width: W * K * imgs.length + 4 * (imgs.length - 1),
  height: H * K,
});
o.data.fill(255);
imgs.forEach((img, n) => {
  for (let j = 0; j < H * K; j++)
    for (let i = 0; i < W * K; i++) {
      const s =
        ((Y + Math.floor(j / K)) * img.width + (X + Math.floor(i / K))) * 4;
      const d = (j * o.width + n * (W * K + 4) + i) * 4;
      for (let c = 0; c < 4; c++) o.data[d + c] = img.data[s + c];
    }
});
fs.writeFileSync(out, PNG.sync.write(o));
