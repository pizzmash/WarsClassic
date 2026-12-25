// Run the unpacked extension in a fresh Chromium profile, against local files only.
// All requests are intercepted. No real HTML, session, login or game record.
import { chromium } from "playwright";
import { createServer } from "node:http";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const input = process.env.WT_INPUT_DIR;
assert(input, "Set WT_INPUT_DIR to the local directory of Unity input files");
// Keep the fixture's Unity calls separate from the extension's read-only checks.
const builds = {
  "72823b8b10282aeb99fa1e4e2d2341100d2d1c65b7cac95e6924abbb6a429f8f": {
    hashes: {
      "production.framework.js":
        "9280a74ff7976110d64468bfd8ded1c41c9b9a86f1884ad9204803a76ea53852",
      "production.loader.js":
        "20b1bfbedb26b8e64910bbb7408d2b0ff453541ff451f32c51be19185ef311c0",
      "production.data":
        "436da98b51fe06f648ba99805043da984752179dbe35262fdfab4f86741bd9c0",
    },
    abi: {
      resolve: 662,
      setInt: 44451,
      loadScene: 45314,
      mate: 6956296,
      analysis: 6916228,
      opening: 6933988,
      layout: 6797592,
      ready: 313,
      applied: 260,
    },
  },
  c6d8ec7ae70a17cfa901c0ca55d56cc6664ed9de8b41a44b5f96dc193ea6540d: {
    hashes: {
      "production.framework.js":
        "f70780d8296eb1469aa20cb9537cd1a212edfdba086fa643ffb2db193ae48910",
      "production.loader.js":
        "33bc415a8292bde1ae77b919f9ea7d538fd04fb77ac75bc4bdc630bb3489cb7e",
      "production.data":
        "17ff75257658319223fc111af25c5d14f156ce2fccbe36b26664187685eef64d",
    },
    abi: {
      resolve: 624,
      setInt: 44626,
      loadScene: 45489,
      mate: 6960500,
      analysis: 6920292,
      opening: 6938092,
      layout: 6801440,
      ready: 317,
      applied: 264,
    },
  },
};
function readInput(name) {
  const file = join(input, name);
  return readFileSync(existsSync(file) ? file : file + ".gz");
}
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const wasm = readInput("production.wasm");
const hash = digest(wasm);
const build = builds[hash];
assert(build, "Unsupported fixture WASM " + hash);
const output = join("analysis/runs", hash.slice(0, 16));
mkdirSync(output, { recursive: true });
const base = "https://shogiwars.heroz.jp/static/webgl/";
const files = new Map([["/production.wasm", wasm]]);
for (const [name, expected] of Object.entries(build.hashes)) {
  const bytes = readInput(name);
  assert.equal(digest(bytes), expected, name);
  files.set("/" + name, bytes);
}
console.log("Unity fixture", hash);
// Stream large assets over loopback, outside the browser automation protocol.
const server = createServer((request, response) => {
  const url = request.url;
  if (!files.has(url)) {
    response.writeHead(404).end();
    return;
  }
  response.setHeader(
    "Access-Control-Allow-Origin",
    "https://shogiwars.heroz.jp",
  );
  response.setHeader("Access-Control-Allow-Private-Network", "true");
  response.setHeader(
    "Content-Type",
    url.endsWith(".js")
      ? "application/javascript"
      : url.endsWith(".wasm")
        ? "application/wasm"
        : "application/octet-stream",
  );
  response.end(files.get(url));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
server.unref();
const local = "http://127.0.0.1:" + server.address().port;
const extension = resolve(process.env.WC_EXTENSION_DIR || "extension");
const id = createHash("sha256")
  .update(extension)
  .digest("hex")
  .slice(0, 32)
  .replace(/./g, (x) => String.fromCharCode(97 + parseInt(x, 16)));
const ctx = await chromium.launchPersistentContext("", {
  locale: "ja-JP",
  channel: "chromium",
  headless: true,
  serviceWorkers: "block",
  viewport: { width: 1280, height: 720 },
  args: [
    "--disable-background-networking",
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
    "--enable-unsafe-swiftshader",
    "--disable-extensions-except=" + extension,
    "--load-extension=" + extension,
  ],
});
try {
  let reviewing = false;
  await ctx.grantPermissions(["local-network-access"], {
    origin: new URL(base).origin,
  });
  await ctx.routeWebSocket("**/*", (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith("chrome-extension://" + id + "/"))
      return route.continue();
    if (url === base + "index.html")
      return route.fulfill({
        contentType: "text/html",
        body: `<!doctype html><style>body{margin:0}#unity-container{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:100%;height:100%}#unity-canvas{width:100%;height:100%}</style>
      <div id="unity-container"><canvas id="unity-canvas"></canvas></div><script src="${local}/production.loader.js"></script>`,
      });
    if (new URL(url).origin === local && files.has(new URL(url).pathname))
      return route.continue();
    if (reviewing && new URL(url).pathname.endsWith("/game_analysis_info")) {
      console.log("Serving local record");
      return route.fulfill({
        headers: { "access-control-allow-origin": "*" },
        json: {
          status: true,
          game_id: "fixture",
          game_type: "s1",
          result: "sente",
          kif: "+7776FU,1|-3334FU,2",
          kif_text: "",
          init_sfen_position:
            "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1",
          user_info: [
            { name: "Sente", dan: 1, avatar: "" },
            { name: "Gote", dan: 1, avatar: "" },
          ],
          analysis_id: "",
          evals: [],
          graph_evals: [],
          analysis_precise_averages: [],
          sente_time_limit: 600,
          gote_time_limit: 600,
        },
      });
    }
    // During review, hold any other requests (including the mate record)
    // inside Playwright. An immediate network error would close the scene.
    if (!reviewing) return route.abort();
  });
  const page = await ctx.newPage();
  const popup = await ctx.newPage();
  await popup.goto("chrome-extension://" + id + "/popup.html");
  await popup.locator("#enabled:enabled").waitFor();

  await page.bringToFront();
  await page.goto(base + "index.html");
  await page.evaluate(
    async ({ local, abi }) => {
      window.unityWebView = {
        init() {},
        destroy() {},
        setMargins() {},
        evaluateJS() {},
        canGoBack() {
          return false;
        },
        goBack() {},
        loadURL() {},
        setVisibility() {},
      };
      window.customAlert = () => {};
      window.unityInstance = await createUnityInstance(
        document.querySelector("canvas"),
        {
          dataUrl: local + "/production.data",
          codeUrl: local + "/production.wasm",
          frameworkUrl: local + "/production.framework.js",
          streamingAssetsUrl: "StreamingAssets",
          companyName: "Offline",
          productName: "Fixture",
          productVersion: "1.0",
          showBanner() {},
        },
      );
      const e = unityInstance.Module.asm,
        t = e.__indirect_function_table;
      const u = (p) => new DataView(e.memory.buffer).getUint32(p, true);
      // Test harness only: Unity's built-in scene names, plus a disposable PlayerPrefs flag.
      const load = (cell) => {
        t.get(abi.resolve)(cell);
        t.get(abi.loadScene)(u(cell), 0);
      };
      window.openAnalysis = (mate) => {
        if (mate) {
          t.get(abi.resolve)(abi.mate);
          t.get(abi.setInt)(u(abi.mate), 1, 0);
        }
        load(abi.analysis);
      };
      window.openHome = () => load(abi.opening);
      window.snapshot = () => {
        const a = u(abi.layout),
          instance = a & 1 ? 0 : u(u(a + 92) + 16);
        const canvas = document.querySelector("canvas");
        const { x, y, width, height } = canvas.getBoundingClientRect();
        return {
          ready:
            instance &&
            new DataView(e.memory.buffer).getUint8(instance + abi.ready),
          state: canvas.dataset.warsclassicState,
          applied: instance ? u(instance + abi.applied) : null,
          x,
          y,
          width,
          height,
          buffer: [canvas.width, canvas.height],
        };
      };
      await new Promise((r) => {
        let frames = 0;
        requestAnimationFrame(function tick() {
          if (++frames > 165) r();
          else requestAnimationFrame(tick);
        });
      });
    },
    { local, abi: build.abi },
  );
  async function check(label, state, applied, width, height) {
    try {
      await page.waitForFunction(
        ([s, a, w, h]) => {
          const d = snapshot();
          return (
            d.state === s &&
            d.applied === a &&
            d.width === w &&
            d.height === h &&
            d.buffer[0] === w &&
            d.buffer[1] === h &&
            d.x === (innerWidth - w) / 2 &&
            d.y === (innerHeight - h) / 2
          );
        },
        [state, applied, width, height],
        { timeout: 10000 },
      );
    } catch (err) {
      console.error(label, await page.evaluate(() => snapshot()));
      throw err;
    }
    console.log(label, state, applied, width, height);
  }
  await check("Opening", "waiting", null, 1280, 720);
  reviewing = true;
  await page.evaluate(() => openAnalysis(false));
  await check("Normal review", "standard", 1, 480, 720);
  await page.waitForFunction(() => snapshot().ready === 1);
  const toggle = popup.getByRole("switch", { name: "検討画面を旧UIにする" });
  assert(await toggle.isChecked());
  await popup.locator("body").screenshot({ path: output + "/popup.png" });
  await page.bringToFront();
  await page.screenshot({ path: output + "/standard.png" });
  // Compare just square 7g before / after playing the first move, then undo it.
  const square = () =>
    page.screenshot({ clip: { x: 548, y: 337, width: 21, height: 24 } });
  const start = await square();
  async function waitForSquare(occupied) {
    for (let tries = 0; tries < 12; ++tries) {
      await page.waitForTimeout(150);
      if (start.equals(await square()) === occupied) return;
    }
    assert.fail(occupied ? "7g pawn should return" : "7g pawn should move");
  }
  await page.mouse.click(565, 515, { delay: 110 });
  await waitForSquare(false);
  await page.waitForTimeout(450);
  await page.screenshot({ path: output + "/next.png" });
  await page.mouse.click(490, 515, { delay: 110 });
  await waitForSquare(true);
  await toggle.uncheck();
  await check("Switch off", undefined, 2, 1280, 720);
  await page.screenshot({ path: output + "/wide.png" });
  await popup.reload();
  await popup.locator("#enabled:enabled").waitFor();
  assert(!(await toggle.isChecked()));
  await toggle.press("Space");
  await check("Switch on", "standard", 1, 480, 720);
  await page.setViewportSize({ width: 450, height: 880 });
  await check("Resized", "standard", 1, 450, 675);
  await page.evaluate(() => openHome());
  await check("Return to Opening", "waiting", null, 450, 880);
  await page.evaluate(() => openAnalysis(true));
  await check("Mate review", "mate", 0, 450, 880);
  await page.setViewportSize({ width: 1280, height: 720 });
  await check("Mate wide", "mate", 2, 1280, 720);
} finally {
  await ctx.close();
  server.close();
}
