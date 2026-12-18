(() => {
  "use strict";

  const CONFIG = Object.freeze({
    url: "/status/status.json",
    intervalMs: 60000,
    timeoutMs: 10000,
    maxAgeMs: 300000,
    futureToleranceMs: 60000
  });

  const ALLOWED = new Set([
    "online",
    "offline",
    "degraded",
    "unknown"
  ]);

  const LABELS = {
    online: "Online",
    offline: "Offline",
    degraded: "Eingeschränkt",
    unknown: "Unbekannt",
    stale: "Veraltet"
  };

  const elements = {
    node: document.getElementById("node-status"),
    network: document.getElementById("network-name"),
    dns: document.getElementById("dns-status"),
    audit: document.getElementById("audit-status"),
    region: document.getElementById("region-name"),
    checkedAt: document.getElementById("status-checked-at")
  };

  if (Object.values(elements).some(element => !element)) {
    console.warn("[Chain2025] Statuskarte unvollständig.");
    return;
  }

  function setValue(element, value, state = "unknown") {
    element.textContent = value;
    element.dataset.status = state;
  }

  function resetStatus(message = "Keine gültige Messung") {
    setValue(elements.node, LABELS.unknown);
    setValue(elements.network, "Chain2025");
    setValue(elements.dns, LABELS.unknown);
    setValue(elements.audit, LABELS.unknown);
    setValue(elements.region, "Switzerland");
    setValue(elements.checkedAt, message);
  }

  function validComponent(component) {
    return (
      component !== null &&
      typeof component === "object" &&
      !Array.isArray(component) &&
      ALLOWED.has(component.status)
    );
  }

  function validCount(value) {
    return (
      value === null ||
      (
        Number.isSafeInteger(value) &&
        value >= 0
      )
    );
  }

  function validateStatus(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("Ungültige Datenstruktur");
    }

    if (data.schemaVersion !== "1.0") {
      throw new Error("Ungültige Schema-Version");
    }

    if (data.network !== "Chain2025") {
      throw new Error("Falsches Netzwerk");
    }

    if (
      !validComponent(data.node) ||
      !validComponent(data.dnsSeed) ||
      !validComponent(data.auditLayer)
    ) {
      throw new Error("Ungültige Statuswerte");
    }

    if (
      !validCount(data.node.blockHeight) ||
      !validCount(data.node.peerCount)
    ) {
      throw new Error("Ungültige Blockchain-Messwerte");
    }

    if (data.region !== "Switzerland") {
      throw new Error("Ungültige Region");
    }

    if (
      typeof data.checkedAt !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(data.checkedAt)
    ) {
      throw new Error("Ungültiger Zeitstempel");
    }

    const timestamp = Date.parse(data.checkedAt);

    if (!Number.isFinite(timestamp)) {
      throw new Error("Zeitstempel nicht lesbar");
    }

    const age = Date.now() - timestamp;

    if (age < -CONFIG.futureToleranceMs) {
      throw new Error("Zeitstempel liegt in der Zukunft");
    }

    return {
      data,
      timestamp,
      stale: age > CONFIG.maxAgeMs
    };
  }

  function renderStatus(result) {
    const { data, timestamp, stale } = result;

    setValue(elements.network, data.network);
    setValue(elements.region, data.region);

    if (stale) {
      setValue(elements.node, LABELS.stale, "stale");
      setValue(elements.dns, LABELS.stale, "stale");
      setValue(elements.audit, LABELS.stale, "stale");
    } else {
      setValue(
        elements.node,
        LABELS[data.node.status],
        data.node.status
      );

      setValue(
        elements.dns,
        LABELS[data.dnsSeed.status],
        data.dnsSeed.status
      );

      setValue(
        elements.audit,
        LABELS[data.auditLayer.status],
        data.auditLayer.status
      );
    }

    const formatted = new Date(timestamp).toLocaleString("de-CH");

    setValue(
      elements.checkedAt,
      stale ? `Veraltet: ${formatted}` : formatted,
      stale ? "stale" : "online"
    );
  }

  async function loadStatus() {
    const controller = new AbortController();

    const timer = setTimeout(
      () => controller.abort(),
      CONFIG.timeoutMs
    );

    try {
      const response = await fetch(CONFIG.url, {
        method: "GET",
        cache: "no-store",
        credentials: "omit",
        signal: controller.signal
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      const validated = validateStatus(data);

      renderStatus(validated);

    } catch (error) {
      resetStatus("Statusdaten nicht verfügbar");

      console.warn(
        "[Chain2025] Statusprüfung:",
        error.message
      );

    } finally {
      clearTimeout(timer);
    }
  }

  resetStatus();
  loadStatus();

  // Kein paralleler Abruf bei langsamen Verbindungen.
  async function scheduleRefresh() {
    await loadStatus();
    setTimeout(scheduleRefresh, CONFIG.intervalMs);
  }

  // Ersten regelmässigen Abruf nach 60 Sekunden starten.
  setTimeout(scheduleRefresh, CONFIG.intervalMs);

})();
