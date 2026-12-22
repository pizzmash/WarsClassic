// Only observe Unity UI state. No interception of the loader, game calls or memory writes.
(() => {
  const layoutTypeCell = 6797592;
  const offsetTable = 6684992;
  const statusKey = "warsclassicState";
  let previousCanvas;

  // IL2CPP field-offset rows, checked before following this build's object graph.
  // A changed layout must not silently turn an unrelated screen into Analysis.
  function compatible(view) {
    const field = (type, index) => {
      const row = view.getUint32(offsetTable + 4 * type, true);
      return row && view.getInt32(row + 4 * index, true);
    };
    return (
      field(3573, 54) === 12 &&
      field(3573, 55) === 16 && // AnalysisLayout
      field(3573, 74) === 260 &&
      field(3573, 83) === 314 &&
      field(3363, 23) === 104 && // AnalysisObjectOperation.boardPlayback
      field(3371, 0) === 16 &&
      field(3371, 5) === 20 && // BoardPlayback
      field(3355, 3) === 28 &&
      field(3355, 8) === 48 &&
      field(3355, 28) === 112 // AnalysisController.isMateMode
    );
  }

  function inspect(memory) {
    const view = new DataView(memory.buffer);
    const word = (p) => view.getUint32(p, true);
    const byte = (p) => view.getUint8(p);
    const pointer = (base, offset) =>
      base && !(base % 4) ? word(base + offset) : 0;
    function named(klass, name) {
      const p = pointer(klass, 8);
      if (!p || byte(p + name.length) !== 0) return false;
      for (let i = 0; i < name.length; ++i) {
        if (byte(p + i) !== name.charCodeAt(i)) return false;
      }
      return true;
    }
    const object = (p, name) =>
      named(pointer(p, 0), name) && pointer(p, 8) !== 0;

    if (!compatible(view)) return "unsupported";
    const klass = word(layoutTypeCell);
    // Unresolved IL2CPP type references are tagged, not object pointers.
    if (!klass || klass & 1) return "waiting";
    if (!named(klass, "AnalysisLayout")) return "unsupported";
    const statics = pointer(klass, 92);
    const layout = pointer(statics, 16);
    if (
      !layout ||
      pointer(layout, 0) !== klass ||
      !pointer(layout, 8) ||
      byte(layout + 314) !== 1
    )
      return "waiting";

    // Resolve the active controller through the targets of OnApplied and
    // kifuPlayingAction. Both exist after Start, even while a record is loading.
    const operation = pointer(pointer(statics, 12), 16);
    if (!object(operation, "AnalysisObjectOperation")) return "waiting";
    const playback = pointer(operation, 104);
    if (
      !object(playback, "BoardPlayback") ||
      pointer(playback, 16) !== operation
    ) {
      return "waiting";
    }
    const controller = pointer(pointer(playback, 20), 16);
    if (
      !object(controller, "AnalysisController") ||
      pointer(controller, 28) !== operation ||
      pointer(controller, 48) !== playback
    ) {
      return "waiting";
    }
    const mode = byte(controller + 112);
    if (mode === 1) return "mate";
    const applied = word(layout + 260);
    if (mode !== 0 || applied > 2) return "unsupported";
    return applied === 1 ? "standard" : "analysis";
  }

  function update() {
    const canvas = document.getElementById("unity-canvas");
    if (previousCanvas && canvas !== previousCanvas)
      delete previousCanvas.dataset[statusKey];
    previousCanvas = canvas;
    if (!canvas) return;
    if (!document.documentElement.hasAttribute("data-warsclassic-enabled")) {
      if (canvas.dataset[statusKey]) delete canvas.dataset[statusKey];
      return;
    }
    let state = "loading";
    try {
      const module = window.unityInstance?.Module;
      if (module && module.canvas === canvas) {
        const memory = module.asm?.memory;
        state =
          memory instanceof WebAssembly.Memory
            ? inspect(memory)
            : "unsupported";
      }
    } catch {
      // Unknown offsets, out-of-range references or a detached buffer.
      state = "unsupported";
    }
    if (canvas.dataset[statusKey] !== state) canvas.dataset[statusKey] = state;
  }

  update();
  setInterval(update, 100);
})();
