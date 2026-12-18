(() => {
  "use strict";

  const CONFIG = {
    liveUrl: "/status/status.json",
    historyUrl: "/status/verification.json",
    refreshMs: 60000,
    timeoutMs: 10000,
    maxAgeMs: 300000
  };

  const labels = {
    online: "Online",
    offline: "Offline",
    degraded: "Eingeschränkt",
    unknown: "Unbekannt",
    stale: "Veraltet"
  };

  const allowed = new Set([
    "online", "offline", "degraded", "unknown"
  ]);

  const ids = {
    network: "dashboard-network",
    node: "dashboard-node-status",
    height: "dashboard-block-height",
    peers: "dashboard-peer-count",
    dns: "dashboard-dns-status",
    checked: "dashboard-checked-at",
    chainId: "dashboard-chain-id",
    consensus: "dashboard-consensus",
    validators: "dashboard-validators",
    historicalHeight: "dashboard-historical-height",
    peerVerification: "dashboard-peer-verification",
    shutdown: "dashboard-shutdown"
  };

  const elements = {};

  for (const [key, id] of Object.entries(ids)) {
    const element = document.getElementById(id);

    if (!element) {
      console.warn("[Chain2025 Dashboard] Missing:", id);
      return;
    }

    elements[key] = element;
  }

  function setValue(key, value) {
    const element = elements[key];
    const text = String(value);

    element.textContent = text;

    const states = {
      "Online": "online",
      "Offline": "offline",
      "Eingeschränkt": "degraded",
      "Unbekannt": "unknown",
      "Veraltet": "stale"
    };

    let state = states[text] || "neutral";

    if (text.startsWith("Veraltet:")) {
      state = "stale";
    }

    if (key === "checked" && text === "Statusdaten nicht verfügbar") {
      state = "unknown";
    }

    if ([
      "chainId",
      "consensus",
      "validators",
      "historicalHeight",
      "peerVerification",
      "shutdown"
    ].includes(key) && text !== "Unbekannt") {
      state = "historical";
    }

    element.dataset.status = state;
  }

  function resetLive(message = "Keine gültige Messung") {
    setValue("network", "Chain2025");
    setValue("node", "Unbekannt");
    setValue("height", "Unbekannt");
    setValue("peers", "Unbekannt");
    setValue("dns", "Unbekannt");
    setValue("checked", message);
  }

  function resetHistorical() {
    for (const key of [
      "chainId",
      "consensus",
      "validators",
      "historicalHeight",
      "peerVerification",
      "shutdown"
    ]) {
      setValue(key, "Unbekannt");
    }
  }

  function validComponent(value) {
    return (
      value &&
      typeof value === "object" &&
      allowed.has(value.status)
    );
  }

  function validCount(value) {
    return (
      value === null ||
      (Number.isSafeInteger(value) && value >= 0)
    );
  }

  function validateLive(data) {
    if (
      !data ||
      data.schemaVersion !== "1.0" ||
      data.network !== "Chain2025" ||
      !validComponent(data.node) ||
      !validComponent(data.dnsSeed) ||
      !validComponent(data.auditLayer) ||
      !validCount(data.node.blockHeight) ||
      !validCount(data.node.peerCount)
    ) {
      throw new Error("Invalid live status");
    }

    if (typeof data.checkedAt !== "string") {
      throw new Error("Missing timestamp");
    }

    const timestamp = Date.parse(data.checkedAt);

    if (!Number.isFinite(timestamp)) {
      throw new Error("Invalid timestamp");
    }

    const age = Date.now() - timestamp;

    if (age < -60000) {
      throw new Error("Future timestamp");
    }

    return {
      data,
      timestamp,
      stale: age > CONFIG.maxAgeMs
    };
  }

  function renderLive(result) {
    const { data, timestamp, stale } = result;

    setValue("network", data.network);

    if (stale) {
      setValue("node", labels.stale);
      setValue("height", labels.stale);
      setValue("peers", labels.stale);
      setValue("dns", labels.stale);
    } else {
      setValue("node", labels[data.node.status]);
      setValue("dns", labels[data.dnsSeed.status]);

      const usable = data.node.status !== "unknown";

      setValue(
        "height",
        usable && data.node.blockHeight !== null
          ? data.node.blockHeight
          : "Unbekannt"
      );

      setValue(
        "peers",
        usable && data.node.peerCount !== null
          ? data.node.peerCount
          : "Unbekannt"
      );
    }

    const formatted = new Date(timestamp).toLocaleString("de-CH", {
      timeZone: "Europe/Zurich"
    });

    setValue(
      "checked",
      stale ? `Veraltet: ${formatted}` : formatted
    );
  }

  function validateHistorical(data) {
    if (
      !data ||
      data.schemaVersion !== "1.0" ||
      data.network !== "Chain2025" ||
      data.verificationType !== "historical-phase1" ||
      data.evidenceSource !== "user-reported-phase1-test-results" ||
      data.blockchain?.chainId !== 2025001 ||
      data.blockchain?.consensus !== "QBFT" ||
      data.blockchain?.verifiedBlockHeight !== 19 ||
      data.validators?.testedCount !== 4 ||
      data.validators?.fullPeerConnectivity !== true ||
      data.shutdown?.result !== "PASS" ||
      data.evidence?.independentlyVerified !== false ||
      data.monitoring?.liveStatusIncluded !== false
    ) {
      throw new Error("Invalid historical verification");
    }

    return data;
  }

  function renderHistorical(data) {
    setValue("chainId", data.blockchain.chainId);
    setValue("consensus", data.blockchain.consensus);
    setValue("validators", data.validators.testedCount);
    setValue("historicalHeight", data.blockchain.verifiedBlockHeight);
    setValue("peerVerification", "PASS");
    setValue("shutdown", data.shutdown.result);
  }

  async function loadJson(url) {
    const controller = new AbortController();

    const timer = setTimeout(
      () => controller.abort(),
      CONFIG.timeoutMs
    );

    try {
      const response = await fetch(url, {
        cache: "no-store",
        credentials: "omit",
        signal: controller.signal
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function refreshLive() {
    try {
      const data = await loadJson(CONFIG.liveUrl);
      renderLive(validateLive(data));
    } catch (error) {
      resetLive("Statusdaten nicht verfügbar");
      console.warn("[Chain2025 Dashboard] Live:", error.message);
    }
  }

  async function refreshHistorical() {
    try {
      const data = await loadJson(CONFIG.historyUrl);
      renderHistorical(validateHistorical(data));
    } catch (error) {
      resetHistorical();

      for (const key of [
        "chainId",
        "consensus",
        "validators",
        "historicalHeight",
        "peerVerification",
        "shutdown"
      ]) {
        elements[key].title = "Historische Nachweise derzeit nicht verfügbar";
      }

      console.warn("[Chain2025 Dashboard] Historical:", error.message);
    }
  }

  resetLive();
  resetHistorical();

  async function cycle() {
    await Promise.all([
      refreshLive(),
      refreshHistorical()
    ]);

    setTimeout(cycle, CONFIG.refreshMs);
  }

  cycle();
})();
