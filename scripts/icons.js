import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const svg = readFileSync("scripts/icon.svg", "utf8");
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const size of [16, 32, 48, 128]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      "<style>body{margin:0}svg{width:100%;height:100%}</style>" + svg,
    );
    await page.screenshot({
      path: "extension/icons/" + size + ".png",
      omitBackground: true,
    });
  }
} finally {
  await browser.close();
}
