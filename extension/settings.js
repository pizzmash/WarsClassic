(() => {
  function apply(enabled) {
    document.documentElement.toggleAttribute(
      "data-warsclassic-enabled",
      enabled !== false,
    );
  }
  chrome.storage.local
    .get({ enabled: true })
    .then(({ enabled }) => apply(enabled));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.enabled) apply(changes.enabled.newValue);
  });
  chrome.runtime.onMessage.addListener((request, _sender, respond) => {
    if (request === "status") {
      respond(
        document.getElementById("unity-canvas")?.dataset.warsclassicState ??
          "loading",
      );
    }
  });
})();
