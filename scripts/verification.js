(() => {
  "use strict";

  const ids = {
    state: "verification-state",
    validators: "verification-validators",
    consensus: "verification-consensus",
    chainId: "verification-chainid",
    height: "verification-height",
    peers: "verification-peers",
    shutdown: "verification-shutdown",
    disclaimer: "verification-disclaimer"
  };

  const elements = {};

  for (const [key, id] of Object.entries(ids)) {
    const element = document.getElementById(id);

    if (!element) {
      console.warn("[Chain2025] Verification element missing:", id);
      return;
    }

    elements[key] = element;
  }

  function setText(key, value) {
    elements[key].textContent = String(value);
  }

  function reset(message) {
    for (const key of Object.keys(elements)) {
      if (key !== "disclaimer") {
        setText(key, "Unbekannt");
      }
    }

    setText("disclaimer", message);
  }

  function valid(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return false;
    }

    const b = data.blockchain;
    const v = data.validators;
    const s = data.shutdown;
    const e = data.evidence;

    return (
      data.schemaVersion === "1.0" &&
      data.network === "Chain2025" &&
      data.verificationType === "historical-phase1" &&
      data.evidenceSource === "user-reported-phase1-test-results" &&
      data.phase?.status === "completed" &&
      b?.chainId === 2025001 &&
      b?.consensus === "QBFT" &&
      Number.isSafeInteger(b?.verifiedBlockHeight) &&
      b.verifiedBlockHeight >= 0 &&
      b.identicalBlockHash === true &&
      v?.testedCount === 4 &&
      v?.simultaneousOperation === true &&
      v?.fullPeerConnectivity === true &&
      v?.blockProduction === true &&
      v?.controlledShutdown === true &&
      s?.result === "PASS" &&
      s?.registeredWorkersStopped === true &&
      s?.networkPortsReleased === true &&
      s?.verifyStopped === "PASS" &&
      Array.isArray(data.acceptanceCriteria) &&
      data.acceptanceCriteria.length === 4 &&
      data.acceptanceCriteria.every(item => item.result === "PASS") &&
      e?.independentlyVerified === false &&
      data.monitoring?.liveStatusIncluded === false
    );
  }

  async function loadVerification() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);

    try {
      const response = await fetch("/status/verification.json", {
        cache: "no-store",
        credentials: "omit",
        signal: controller.signal
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();

      if (!valid(data)) {
        throw new Error("Verification data invalid");
      }

      setText("state", "Technische Kriterien dokumentiert");
      setText("validators", data.validators.testedCount);
      setText("consensus", data.blockchain.consensus);
      setText("chainId", data.blockchain.chainId);
      setText("height", data.blockchain.verifiedBlockHeight);
      setText(
        "peers",
        data.validators.fullPeerConnectivity ? "PASS" : "Unbekannt"
      );
      setText("shutdown", data.shutdown.result);

      setText(
        "disclaimer",
        "Historische Phase-1-Testergebnisse laut dokumentierten Prüfprotokollen. " +
        "Die Originalnachweise wurden hier noch nicht unabhängig verifiziert. " +
        "Diese Anzeige bestätigt keinen aktuellen Node-Betrieb."
      );

    } catch (error) {
      reset("Historische Nachweise derzeit nicht verfügbar.");

      console.warn(
        "[Chain2025] Historical verification:",
        error.message
      );

    } finally {
      clearTimeout(timer);
    }
  }

  reset("Historische Nachweise werden geladen.");
  loadVerification();
})();
