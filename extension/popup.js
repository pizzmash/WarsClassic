const toggle = document.getElementById("enabled");
const statusLine = document.getElementById("status");
const messages = {
  loading: "ゲームを読み込んでいます",
  waiting: "棋譜を開くと旧配置に切り替わります",
  analysis: "旧配置に切り替えています",
  standard: "旧配置で表示中です",
  mate: "詰めバトの検討は対象外です",
  unsupported: "このバージョンには対応していません",
};

async function refresh() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const state =
    tab && (await chrome.tabs.sendMessage(tab.id, "status").catch(() => null));
  const message = toggle.checked
    ? (messages[state] ??
      "将棋ウォーズのゲーム画面を開くか、再読み込みしてください")
    : "ゲーム本来の配置を使用します";
  if (statusLine.textContent !== message) statusLine.textContent = message;
}

chrome.storage.local.get({ enabled: true }).then(({ enabled }) => {
  toggle.checked = enabled;
  toggle.disabled = false;
  refresh();
  setInterval(refresh, 750);
});

toggle.addEventListener("change", async () => {
  await chrome.storage.local.set({ enabled: toggle.checked });
  refresh();
});
