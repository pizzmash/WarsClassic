// Only observe Unity UI state. No interception of the loader, game calls or memory writes.
(() => {
  // Linear memory addresses and field indices for each reviewed UI layout.
  // Offsets in bytes are verified against the live field table before use.
  const builds = [
    {
      // 2026-12-24, c6d8ec7ae70a17cf
      offsetTable: 6688736,
      layoutTypeCell: 6801440,
      layoutType: 3580,
      onAppliedIndex: 56,
      instanceIndex: 57,
      applied: { index: 76, offset: 264 },
      started: { index: 100, offset: 416 },
      mate: { index: 29, offset: 116 },
    },
    {
      // 2026-12-22, 72823b8b10282aeb
      offsetTable: 6684992,
      layoutTypeCell: 6797592,
      layoutType: 3573,
      onAppliedIndex: 54,
      instanceIndex: 55,
      applied: { index: 74, offset: 260 },
      started: { index: 83, offset: 314 },
      mate: { index: 28, offset: 112 },
    },
  ];
  const statusKey = "warsclassicState";
  let previousCanvas;

  // IL2CPP field-offset rows, checked before following this build's object graph.
  // A changed layout must not silently turn an unrelated screen into Analysis.
  function compatible(view, build) {
    const { offsetTable, layoutType, applied, started, mate } = build;
    const field = (type, index) => {
      const row = view.getUint32(offsetTable + 4 * type, true);
      // A different build may contain arbitrary non-pointer data at this address.
      if (!row || row % 4 || row + 4 * index + 4 > view.byteLength) return null;
      return view.getInt32(row + 4 * index, true);
    };
    return (
      field(layoutType, build.onAppliedIndex) === 12 &&
      field(layoutType, build.instanceIndex) === 16 && // AnalysisLayout
      field(layoutType, applied.index) === applied.offset &&
      field(layoutType, started.index) === started.offset &&
      field(3363, 23) === 104 && // AnalysisObjectOperation.boardPlayback
      field(3371, 0) === 16 &&
      field(3371, 5) === 20 && // BoardPlayback
      field(3355, 3) === 28 &&
      field(3355, 8) === 48 &&
      field(3355, mate.index) === mate.offset // AnalysisController.isMateMode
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

    const matches = builds.filter((build) => compatible(view, build));
    if (matches.length !== 1) return "unsupported";
    const [build] = matches;
    const klass = word(build.layoutTypeCell);
    // Unresolved IL2CPP type references are tagged, not object pointers.
    if (!klass || klass & 1) return "waiting";
    if (!named(klass, "AnalysisLayout")) return "unsupported";
    const statics = pointer(klass, 92);
    const layout = pointer(statics, 16);
    if (
      !layout ||
      pointer(layout, 0) !== klass ||
      !pointer(layout, 8) ||
      byte(layout + build.started.offset) !== 1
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
    const mode = byte(controller + build.mate.offset);
    if (mode === 1) return "mate";
    const applied = word(layout + build.applied.offset);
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
