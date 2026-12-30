import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { JourneyMascot, mascotExpressions, type MascotPose } from "../src/components/course/journey-mascot";

// Use Next's existing renderer; no additional dependency or external image service.
const nextRequire = createRequire(require.resolve("next/package.json"));
const sharp = nextRequire("sharp");
const output = path.resolve("public/brand/owl-may");

async function main() {
  await mkdir(output, { recursive: true });
  const motion = await readFile(path.resolve("src/app/mascot-motion.css"), "utf8");
  const svgOnly = process.argv.includes("--svg-only");
  const poses = Object.keys(mascotExpressions) as MascotPose[];
  for (const pose of poses) {
    const svg = renderToStaticMarkup(createElement(JourneyMascot, { pose }));
    await writeFile(path.join(output, `${pose}.svg`), svg.replace(/(<svg[^>]*>)/, "$1<style>" + motion + "</style>"));
    if (!svgOnly) await sharp(Buffer.from(svg)).resize(1080, 1140).png().toFile(path.join(output, `${pose}.png`));
  }
  const cards = poses.map((pose) => `<article><img src="${pose}.svg" alt="Cú Mây ${mascotExpressions[pose]}"><h2>${mascotExpressions[pose]}</h2><div><a href="${pose}.png" download>Tải PNG</a><a href="${pose}.svg" download>Tải SVG</a></div></article>`).join("\n");
  await writeFile(path.join(output, "index.html"), `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cú Mây · Bộ biểu cảm</title>
<style>*{box-sizing:border-box}body{margin:0;padding:48px 24px;background:#f7f4fc;color:#38285b;font-family:system-ui,sans-serif}main{max-width:1080px;margin:auto}header{margin-bottom:32px}h1{font-size:36px;margin:8px 0}header span{color:#158b80;font-weight:750;letter-spacing:2px;font-size:12px}p{line-height:1.7;color:#68577d}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:20px}article{background:white;border:1px solid #e5dcf4;border-radius:24px;padding:24px;text-align:center}img{width:180px;max-width:100%;height:190px}h2{font-size:16px;text-transform:capitalize;margin:16px 0}article div{display:flex;justify-content:center;gap:16px}a{color:#6544b7;font-size:13px;font-weight:700;text-underline-offset:4px}footer{margin-top:28px;font-size:13px;color:#68577d}</style></head>
<body><main><header><span>NGƯỜI BẠN NHỎ · HÀNH TRÌNH LỚN</span><h1>Xin chào, mình là Cú Mây!</h1><p>Một chú cú ham học, khoác chiếc khăn xanh và luôn ở đây để cổ vũ bạn.<br>Bộ 8 biểu cảm dùng chung cho website và fanpage.</p></header><div class="grid">${cards}</div><footer>PNG nền trong suốt · 1080 × 1140 px · SVG có thể phóng lớn. Giữ nguyên màu tím, khăn xanh và tỉ lệ khi sử dụng để đồng bộ nhận diện.</footer></main></body></html>`);
  console.log(`Exported ${poses.length} owl expressions (${svgOnly ? "animated SVG" : "animated SVG + transparent PNG"}) to ${output}`);
}

main().catch((error: unknown) => { console.error(error); process.exitCode = 1; });
