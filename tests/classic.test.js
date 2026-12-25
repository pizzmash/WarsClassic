import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync("extension/classic.js", "utf8");

function installFieldTable(set, build) {
  const current = build === "dec24";
  const offsetTable = current ? 6688736 : 6684992;
  for (const [index, row, fields] of [
    current
      ? [3580, 12000, { 56: 12, 57: 16, 76: 264, 100: 416 }]
      : [3573, 1000, { 54: 12, 55: 16, 74: 260, 83: 314 }],
    [3363, 2000, { 23: 104 }],
    [3371, 3000, { 0: 16, 5: 20 }],
    current
      ? [3355, 13000, { 3: 28, 8: 48, 29: 116 }]
      : [3355, 4000, { 3: 28, 8: 48, 28: 112 }],
  ]) {
    set(offsetTable + index * 4, row);
    for (const [field, offset] of Object.entries(fields))
      set(row + 4 * field, offset);
  }
}

function fixture(build = "dec22") {
  const memory = new WebAssembly.Memory({ initial: 106 });
  const data = new DataView(memory.buffer);
  const set = (addr, value) => data.setUint32(addr, value, true);
  const byte = (addr, value) => data.setUint8(addr, value);
  installFieldTable(set, build);
  function object(ptr, name) {
    const klass = ptr + 400;
    set(ptr, klass);
    set(ptr + 8, ptr + 700);
    set(klass + 8, ptr + 600);
    new Uint8Array(memory.buffer, ptr + 600, name.length).set(
      Buffer.from(name),
    );
  }
  object(5000, "AnalysisLayout");
  object(6000, "AnalysisObjectOperation");
  object(7000, "BoardPlayback");
  object(8000, "AnalysisController");
  const current = build === "dec24";
  set(current ? 6801440 : 6797592, 5400);
  set(5400 + 92, 9100);
  set(9100 + 16, 5000);
  set(9100 + 12, 9200);
  set(9200 + 16, 6000);
  set(6000 + 104, 7000);
  set(7000 + 16, 6000);
  set(7000 + 20, 9300);
  set(9300 + 16, 8000);
  set(8000 + 28, 6000);
  set(8000 + 48, 7000);
  byte(5000 + (current ? 416 : 314), 1);
  set(5000 + (current ? 264 : 260), 2);

  const canvas = { dataset: {} };
  const module = { canvas, asm: { memory } };
  const window = { unityInstance: { Module: module } };
  const document = {
    documentElement: { hasAttribute: () => true },
    getElementById: () => canvas,
  };
  let tick;
  vm.runInNewContext(source, {
    window,
    document,
    WebAssembly,
    setInterval(fn) {
      tick = fn;
    },
  });
  return {
    set,
    byte,
    module,
    canvas,
    document,
    memory,
    state() {
      tick();
      return canvas.dataset.warsclassicState;
    },
  };
}

test("only the expected page is matched and all manifest resources exist", () => {
  const manifest = JSON.parse(readFileSync("extension/manifest.json"));
  assert.deepEqual(manifest.permissions, ["storage"]);
  assert(!manifest.host_permissions);
  for (const script of manifest.content_scripts) {
    assert.deepEqual(script.matches, [
      "https://shogiwars.heroz.jp/static/webgl/*",
    ]);
    for (const file of [...script.js, ...(script.css ?? [])])
      assert(existsSync("extension/" + file));
  }
  for (const file of [
    ...Object.values(manifest.icons),
    manifest.action.default_popup,
  ]) {
    assert(existsSync("extension/" + file));
  }
});

test("wide, standard and tall layouts stay eligible and memory is read-only", () => {
  const { set, state, memory } = fixture();
  for (const [layout, result] of [
    [2, "analysis"],
    [1, "standard"],
    [0, "analysis"],
    [3, "unsupported"],
  ]) {
    set(5260, layout);
    const before = Buffer.from(memory.buffer.slice(0));
    assert.equal(state(), result);
    assert(before.equals(Buffer.from(memory.buffer)));
  }
});

test("mate review, incomplete initialization and destroyed scene are excluded", () => {
  const { set, byte, state } = fixture();
  byte(8112, 1);
  assert.equal(state(), "mate");
  byte(8112, 2);
  assert.equal(state(), "unsupported");
  byte(8112, 0);
  byte(5314, 0);
  assert.equal(state(), "waiting");
  byte(5314, 1);
  assert.equal(state(), "analysis");
  set(9116, 0);
  assert.equal(state(), "waiting");
  set(6797592, 0x20006c81);
  assert.equal(state(), "waiting");
});

test("unknown layout, unrelated objects and stale delegates never activate CSS", () => {
  for (const [addr, value] of [
    [4000 + 28 * 4, 113],
    [8600, 0],
    [7020, 0],
    [8048, 0],
    [5008, 0],
    [6797592, 0xfffffff0],
  ]) {
    const { set, state } = fixture();
    set(addr, value);
    assert.match(state(), /^(waiting|unsupported)$/);
  }
});

test("memory growth, mismatched module and canvas replacement", () => {
  const { module, memory, document, canvas, state } = fixture();
  memory.grow(1);
  assert.equal(state(), "analysis");
  module.canvas = {};
  assert.equal(state(), "loading");
  module.canvas = canvas;
  assert.equal(state(), "analysis");
  document.getElementById = () => null;
  assert.equal(state(), undefined);
});

test("disabled extension drops the state and no longer reads Unity", () => {
  const { module, document, state } = fixture();
  assert.equal(state(), "analysis");
  document.documentElement.hasAttribute = () => false;
  let reads = 0;
  Object.defineProperty(module, "asm", {
    get() {
      reads++;
    },
  });
  assert.equal(state(), undefined);
  assert.equal(reads, 0);
});

test("Dec 24 reads the new screen fields even if old positions contain unrelated data", () => {
  const { set, byte, state } = fixture("dec24");
  set(5260, 9);
  byte(8112, 1);
  assert.equal(state(), "analysis");
  set(5264, 1);
  assert.equal(state(), "standard");
  byte(8116, 1);
  assert.equal(state(), "mate");
  byte(5416, 0);
  assert.equal(state(), "waiting");
});

test("unknown, mixed or ambiguous field tables stay inactive", () => {
  const { set, state } = fixture("dec24");
  set(13000 + 29 * 4, 112);
  assert.equal(state(), "unsupported");
  set(13000 + 29 * 4, 116);
  set(6684992 + 3573 * 4, 0xfffffffc);
  assert.equal(state(), "analysis");
  installFieldTable(set, "dec22");
  assert.equal(state(), "unsupported");
});
