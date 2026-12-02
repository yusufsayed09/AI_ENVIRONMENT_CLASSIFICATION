(function () {
  let DATA = window.ENV_STUDIO_DATA;

  const API_BASE =
    window.location.protocol === "file:" ||
    ["5500", "3000", "5173", "8080"].includes(window.location.port)
      ? "http://127.0.0.1:5000/api"
      : "/api";

  const state = {
    activeSection: "overview",
    matrixFilter: "all",
    activePreset: "chess",
    answerKeyMode: true,
    quizSelections: {},
    customText: "",
    selectedChips: {},
    assumptionMode: true,
    lastCustomResult: null,
    historyRuns: [],
    backendOnline: false
  };

  // Navigation & Sections
  const navLinks = document.querySelectorAll(".nav-link");
  const jumpButtons = document.querySelectorAll("[data-jump]");
  const sections = {
    overview: document.getElementById("section-overview"),
    testsuite: document.getElementById("section-testsuite"),
    classifier: document.getElementById("section-classifier"),
    report: document.getElementById("section-report")
  };

  // Section 1: Overview & Rubric
  const matrixFilterGroup = document.getElementById("matrixFilterGroup");
  const rubricMatrixBody = document.getElementById("rubricMatrixBody");

  // Section 2: Test Suite & Answer Key
  const presetTabs = document.querySelectorAll(".preset-card-tab");
  const answerKeyToggle = document.getElementById("answerKeyToggle");
  const resetQuizBtn = document.getElementById("resetQuizBtn");
  const presetDescription = document.getElementById("presetDescription");
  const presetDomain = document.getElementById("presetDomain");
  const presetCaveat = document.getElementById("presetCaveat");
  const presetDiagnosticBox = document.getElementById("presetDiagnosticBox");
  const presetBadgesSummary = document.getElementById("presetBadgesSummary");
  const quizScoreLabel = document.getElementById("quizScoreLabel");
  const presetDimensionsGrid = document.getElementById("presetDimensionsGrid");

  // Section 3: Custom Classifier
  const assumptionModeToggle = document.getElementById("assumptionModeToggle");
  const customInput = document.getElementById("customInput");
  const loadExampleBtn = document.getElementById("loadExampleBtn");
  const clearChipsBtn = document.getElementById("clearChipsBtn");
  const propertyChipsContainer = document.getElementById("propertyChipsContainer");
  const classifyNowBtn = document.getElementById("classifyNowBtn");
  const resetCustomBtn = document.getElementById("resetCustomBtn");
  const customMatchMeta = document.getElementById("customMatchMeta");
  const customDiagnosticBox = document.getElementById("customDiagnosticBox");
  const customDimensionsGrid = document.getElementById("customDimensionsGrid");

  // Section 4: Export Report
  const copyReportBtn = document.getElementById("copyReportBtn");
  const printReportBtn = document.getElementById("printReportBtn");
  const reportPreviewContainer = document.getElementById("reportPreviewContainer");
  const toast = document.getElementById("toast");

  async function init() {
    renderMatrixFilters();
    renderRubricMatrix();
    renderQuickChips();
    bindEvents();
    updateCustomResultLocal();
    renderTestSuite();
    renderCustomClassifier();
    renderReportSection();

    await hydrateFromBackend();
  }

  async function hydrateFromBackend() {
    try {
      const presetsRes = await fetch(`${API_BASE}/presets`);
      if (presetsRes.ok) {
        const payload = await presetsRes.json();
        if (payload.dimensions && payload.presets) {
          DATA = {
            ...DATA,
            dimensions: payload.dimensions,
            presets: payload.presets
          };
          state.backendOnline = true;
          renderMatrixFilters();
          renderRubricMatrix();
          renderTestSuite();
        }
      }
      await fetchHistory();
    } catch {
      state.backendOnline = false;
    }
  }

  async function fetchHistory() {
    try {
      const res = await fetch(`${API_BASE}/history`);
      if (!res.ok) return;
      const payload = await res.json();
      state.historyRuns = payload.runs || [];
      state.backendOnline = true;
      renderReportSection();
    } catch {
      state.backendOnline = false;
    }
  }

  function bindEvents() {
    navLinks.forEach((btn) => {
      btn.addEventListener("click", () => switchSection(btn.dataset.section));
    });

    jumpButtons.forEach((btn) => {
      btn.addEventListener("click", () => switchSection(btn.dataset.jump));
    });

    presetTabs.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activePreset = btn.dataset.preset;
        state.quizSelections = {};
        presetTabs.forEach((b) => {
          const active = b === btn;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-selected", String(active));
        });
        renderTestSuite();
      });
    });

    answerKeyToggle.addEventListener("change", () => {
      state.answerKeyMode = answerKeyToggle.checked;
      resetQuizBtn.classList.toggle("is-hidden", state.answerKeyMode);
      renderTestSuite();
    });

    resetQuizBtn.addEventListener("click", () => {
      state.quizSelections = {};
      renderTestSuite();
    });

    assumptionModeToggle.addEventListener("change", () => {
      state.assumptionMode = assumptionModeToggle.checked;
      updateCustomResultLocal();
      renderCustomClassifier();
      renderReportSection();
    });

    customInput.addEventListener("input", () => {
      state.customText = customInput.value;
      updateCustomResultLocal();
      renderCustomClassifier();
      renderReportSection();
    });

    loadExampleBtn.addEventListener("click", () => {
      state.customText = DATA.sampleCustomText;
      customInput.value = state.customText;
      updateCustomResultLocal();
      renderCustomClassifier();
      renderReportSection();
    });

    clearChipsBtn.addEventListener("click", () => {
      state.selectedChips = {};
      updateChipVisuals();
      updateCustomResultLocal();
      renderCustomClassifier();
      renderReportSection();
    });

    classifyNowBtn.addEventListener("click", runServerClassification);

    resetCustomBtn.addEventListener("click", () => {
      state.customText = "";
      state.selectedChips = {};
      customInput.value = "";
      updateChipVisuals();
      updateCustomResultLocal();
      renderCustomClassifier();
      renderReportSection();
    });

    copyReportBtn.addEventListener("click", copyReportToClipboard);
    printReportBtn.addEventListener("click", () => window.print());
  }

  async function runServerClassification() {
    state.customText = customInput.value;
    const trimmed = state.customText.trim();
    const hasHints = Object.keys(state.selectedChips).length > 0;

    if (!trimmed && !hasHints) {
      updateCustomResultLocal();
      renderCustomClassifier();
      customInput.focus();
      showToast("Enter an environment description or pick at least one quick toggle.");
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/classify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: trimmed,
          hints: state.selectedChips,
          ambiguity_check: state.assumptionMode
        })
      });

      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Unable to classify input.");
        return;
      }
      state.lastCustomResult = data;
      state.backendOnline = true;
      renderCustomClassifier();
      await fetchHistory();
      showToast("Classified & saved to SQLite history.");
    } catch {
      updateCustomResultLocal();
      renderCustomClassifier();
      renderReportSection();
      showToast("Backend offline — classified locally.");
    }
  }

  function switchSection(sectionId) {
    state.activeSection = sectionId;
    navLinks.forEach((btn) => {
      const active = btn.dataset.section === sectionId;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
    });

    Object.entries(sections).forEach(([id, el]) => {
      const active = id === sectionId;
      el.classList.toggle("is-hidden", !active);
      el.classList.toggle("is-active", active);
    });

    if (sectionId === "report") {
      fetchHistory();
      renderReportSection();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Section 1: Rubric Matrix
  function renderMatrixFilters() {
    matrixFilterGroup.innerHTML = "";
    matrixFilterGroup.appendChild(createFilterPill("all", "All Axes"));
    DATA.dimensions.forEach((dim) => {
      matrixFilterGroup.appendChild(createFilterPill(dim.id, dim.name));
    });
  }

  function createFilterPill(id, text) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "filter-pill" + (state.matrixFilter === id ? " is-active" : "");
    btn.textContent = text;
    btn.addEventListener("click", () => {
      state.matrixFilter = id;
      renderMatrixFilters();
      renderRubricMatrix();
    });
    return btn;
  }

  function renderRubricMatrix() {
    rubricMatrixBody.innerHTML = "";
    const dims =
      state.matrixFilter === "all"
        ? DATA.dimensions
        : DATA.dimensions.filter((d) => d.id === state.matrixFilter);

    dims.forEach((dim) => {
      dim.rubric.forEach((entry, idx) => {
        const tr = document.createElement("tr");

        const tdDim = document.createElement("td");
        tdDim.className = "rubric-dim-cell";
        tdDim.textContent = idx === 0 ? dim.name : "";

        const tdLabel = document.createElement("td");
        tdLabel.innerHTML = `<span class="rubric-pill">${escapeHtml(entry.label)}</span>`;

        const tdRule = document.createElement("td");
        tdRule.textContent = entry.rule;

        const tdCues = document.createElement("td");
        tdCues.innerHTML = `<span class="kw-list">${escapeHtml(entry.keywords.join(", "))}</span>`;

        tr.append(tdDim, tdLabel, tdRule, tdCues);
        rubricMatrixBody.appendChild(tr);
      });
    });
  }

  // Section 2: Test Suite & Answer Key
  function renderTestSuite() {
    const preset = DATA.presets[state.activePreset];
    presetDescription.textContent = preset.description;
    presetDomain.textContent = preset.domain;
    presetCaveat.textContent = `Model Caveat: ${preset.caveat}`;

    renderStatusBanner(presetDiagnosticBox, preset.diagnostic, "5/5 Verified");

    presetBadgesSummary.innerHTML = "";
    if (state.answerKeyMode) {
      DATA.dimensions.forEach((dim) => {
        const tag = document.createElement("span");
        tag.className = "summary-tag";
        tag.textContent = `${dim.name}: ${preset.classifications[dim.id].label}`;
        presetBadgesSummary.appendChild(tag);
      });
      quizScoreLabel.textContent = "Answer Key Active";
    } else {
      const answered = Object.keys(state.quizSelections).length;
      const correct = DATA.dimensions.filter(
        (d) => state.quizSelections[d.id] === preset.classifications[d.id].label
      ).length;
      quizScoreLabel.textContent = `Self-Check: ${correct}/${answered} matched (${answered}/5 picked)`;
    }

    renderDimensionCards(presetDimensionsGrid, preset.classifications, true);
  }

  // Section 3: Custom Classifier
  function renderQuickChips() {
    propertyChipsContainer.innerHTML = "";
    DATA.quickChips.forEach((group) => {
      const row = document.createElement("div");
      row.className = "chip-axis-row";

      const title = document.createElement("div");
      title.className = "chip-axis-title";
      title.textContent = group.axisName;
      row.appendChild(title);

      const list = document.createElement("div");
      list.className = "chip-list";

      group.chips.forEach((chip) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "prop-chip";
        btn.textContent = chip.label;
        btn.dataset.axisId = group.axisId;
        btn.dataset.target = chip.target;

        btn.addEventListener("click", () => {
          if (state.selectedChips[group.axisId] === chip.target) {
            delete state.selectedChips[group.axisId];
          } else {
            state.selectedChips[group.axisId] = chip.target;
          }
          updateChipVisuals();
          updateCustomResultLocal();
          renderCustomClassifier();
          renderReportSection();
        });

        list.appendChild(btn);
      });

      row.appendChild(list);
      propertyChipsContainer.appendChild(row);
    });
  }

  function updateChipVisuals() {
    propertyChipsContainer.querySelectorAll(".prop-chip").forEach((btn) => {
      const selected = state.selectedChips[btn.dataset.axisId] === btn.dataset.target;
      btn.classList.toggle("is-selected", selected);
    });
  }

  function updateCustomResultLocal() {
    state.lastCustomResult = classifyCustomEnvironmentLocal(
      state.customText,
      state.selectedChips,
      state.assumptionMode
    );
  }

  function renderCustomClassifier() {
    const res = state.lastCustomResult;
    customMatchMeta.textContent = `${res.matchedCount}/5 matched directly`;
    renderStatusBanner(
      customDiagnosticBox,
      {
        status: res.diagnostic.status,
        tag: res.diagnostic.tag,
        summary: res.diagnostic.description,
        notes: res.diagnostic.notes
      },
      res.diagnostic.summary
    );
    renderDimensionCards(customDimensionsGrid, res.classifications, false);
  }

  function keywordMatches(text, keyword) {
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(^|[^a-z-])${escaped}(?![a-z-])`);
    return regex.test(text);
  }

  function classifyCustomEnvironmentLocal(rawText, selectedChips, assumptionMode) {
    const normalized = rawText.trim().toLowerCase();
    const classifications = {};
    const conflicts = [];
    const missingAxes = [];
    let matchedCount = 0;

    DATA.dimensions.forEach((dim) => {
      const chipChoice = selectedChips[dim.id] || null;
      const textMatches = [];

      dim.rubric.forEach((rule) => {
        const hits = rule.keywords.filter((kw) => keywordMatches(normalized, kw));
        if (hits.length > 0) {
          textMatches.push({ label: rule.label, hits });
        }
      });

      let finalLabel = null;
      let source = "";
      let justification = "";
      const steps = [];

      if (chipChoice && textMatches.length > 0) {
        const conflicting = textMatches.filter((m) => m.label !== chipChoice);
        if (conflicting.length > 0) {
          const hitList = conflicting.map((c) => `${c.label} (${c.hits.join(", ")})`).join("; ");
          conflicts.push(`${dim.name}: Toggle "${chipChoice}" overrides conflicting text cues for ${hitList}.`);
          source = "Conflict Resolved";
          steps.push(`Quick toggle selected: ${chipChoice}.`);
          steps.push(`Conflicting text cues: ${hitList}.`);
          steps.push("Priority rule applied: explicit toggle overrides text heuristic.");
          justification = `Assigned ${chipChoice} via quick toggle, overriding conflicting text cues (${hitList}).`;
        } else {
          source = "Toggle + Text";
          const allHits = textMatches.flatMap((m) => m.hits);
          steps.push(`Quick toggle selected: ${chipChoice}.`);
          steps.push(`Corroborated by text cues: "${allHits.join('", "')}".`);
          justification = `Both the quick toggle and text cues ("${allHits.join('", "')}") confirm ${chipChoice}.`;
        }
        finalLabel = chipChoice;
        matchedCount += 1;
      } else if (chipChoice) {
        finalLabel = chipChoice;
        source = "Quick Toggle";
        matchedCount += 1;
        steps.push(`Explicit quick toggle: ${chipChoice}.`);
        steps.push("Rule applied directly from selected constraint.");
        justification = `Assigned ${chipChoice} directly from the selected quick attribute toggle.`;
      } else if (textMatches.length === 1) {
        finalLabel = textMatches[0].label;
        source = "Matched Text";
        matchedCount += 1;
        const ruleObj = dim.rubric.find((r) => r.label === finalLabel);
        steps.push(`Matched keywords: "${textMatches[0].hits.join('", "')}".`);
        steps.push(`Rule applied: ${ruleObj.rule}`);
        justification = `Matched "${textMatches[0].hits.join('", "')}" in the scenario description, satisfying ${finalLabel}.`;
      } else if (textMatches.length > 1) {
        const sorted = [...textMatches].sort((a, b) => b.hits.length - a.hits.length);
        const winner =
          sorted[0].hits.length > sorted[1].hits.length
            ? sorted[0]
            : sorted.find((m) => m.label === dim.defaultLabel) || sorted[0];

        finalLabel = winner.label;
        source = "Conflict Resolved";
        matchedCount += 1;
        const summaryStr = textMatches.map((m) => `${m.label} [${m.hits.join(", ")}]`).join(" vs. ");
        conflicts.push(`${dim.name}: Mixed cues (${summaryStr}). Resolved to ${finalLabel}.`);
        steps.push(`Conflicting cues detected: ${summaryStr}.`);
        steps.push(`Conservative tie-break applied -> ${finalLabel}.`);
        justification = `Conflicting cues were detected (${summaryStr}); resolved conservatively to ${finalLabel}.`;
      } else {
        missingAxes.push(dim.name);
        if (assumptionMode) {
          finalLabel = dim.defaultLabel;
          source = "Default Assumption";
          steps.push("No matching keywords or quick toggle provided.");
          steps.push(`Ambiguity/Assumptions ON -> applied ${dim.defaultLabel}.`);
          justification = dim.defaultAssumption;
        } else {
          finalLabel = "Undetermined";
          source = "Needs Spec";
          steps.push("No matching keywords or quick toggle provided.");
          steps.push("Ambiguity/Assumptions OFF -> marked Undetermined.");
          justification = `Insufficient specification for ${dim.name}. Enable Ambiguity / Assumptions or select a quick toggle.`;
        }
      }

      classifications[dim.id] = { label: finalLabel, source, justification, steps };
    });

    const isEmpty = normalized.length === 0 && Object.keys(selectedChips).length === 0;
    const notes = [...conflicts];
    if (missingAxes.length > 0) {
      notes.push(
        assumptionMode
          ? `Underspecified axes (${missingAxes.join(", ")}) used conservative AIMA default assumptions.`
          : `Underspecified axes (${missingAxes.join(", ")}) were marked Undetermined.`
      );
    }

    let diagnostic;
    if (isEmpty) {
      diagnostic = {
        status: "warning",
        tag: "Awaiting Input",
        summary: "0/5 specified",
        description: "Describe a custom scenario or pick quick attribute toggles to evaluate all five dimensions.",
        notes
      };
    } else if (conflicts.length > 0 || missingAxes.length > 0) {
      diagnostic = {
        status: "warning",
        tag: conflicts.length > 0 ? "Ambiguity / Conflict Detected" : "Assumptions Applied",
        summary: `${matchedCount}/5 specified`,
        description:
          conflicts.length > 0
            ? "Conflicting signals were detected and resolved using explicit priority rules."
            : "Missing signals were handled according to the Ambiguity / Assumptions toggle.",
        notes
      };
    } else {
      diagnostic = {
        status: "clean",
        tag: "Complete Specification",
        summary: "5/5 specified",
        description: "All five dimensions matched clear textual cues or quick toggles with zero conflicts.",
        notes: []
      };
    }

    return {
      title: "Custom Environment Run",
      classifications,
      diagnostic,
      matchedCount
    };
  }

  // Shared UI Components
  function renderStatusBanner(container, diag, rightMeta) {
    container.className = "status-banner " + (diag.status === "warning" ? "has-warning" : "is-clean");
    container.innerHTML = "";

    const top = document.createElement("div");
    top.className = "banner-top";
    top.innerHTML = `<span class="banner-pill">${escapeHtml(diag.tag)}</span><span class="mono-chip">${escapeHtml(rightMeta || "")}</span>`;

    const p = document.createElement("p");
    p.textContent = diag.summary;
    container.append(top, p);

    if (diag.notes && diag.notes.length > 0) {
      const ul = document.createElement("ul");
      diag.notes.forEach((n) => {
        const li = document.createElement("li");
        li.textContent = n;
        ul.appendChild(li);
      });
      container.appendChild(ul);
    }
  }

  function renderDimensionCards(gridEl, sourceData, allowQuiz) {
    gridEl.innerHTML = "";
    const showKey = !allowQuiz || state.answerKeyMode;

    DATA.dimensions.forEach((dim, idx) => {
      const item = sourceData[dim.id];
      const card = document.createElement("article");
      card.className = "dim-card";

      const top = document.createElement("div");
      top.className = "dim-top";

      const title = document.createElement("div");
      title.className = "dim-title";
      title.innerHTML = `<span class="dim-idx">0${idx + 1}</span><span class="dim-label-name">${escapeHtml(dim.name)}</span>`;

      const badges = document.createElement("div");
      badges.className = "dim-badges";

      const revealed = showKey || state.quizSelections[dim.id] === item.label;

      if (revealed) {
        const ans = document.createElement("span");
        ans.className = "answer-badge";
        ans.textContent = item.label;

        const org = document.createElement("span");
        org.className = "origin-badge";
        if (item.source === "Answer Key") {
          org.classList.add("is-key");
        } else if (
          item.source.includes("Assumption") ||
          item.source.includes("Conflict") ||
          item.source.includes("Needs")
        ) {
          org.classList.add("is-warn");
        }
        org.textContent = item.source;
        badges.append(ans, org);
      } else {
        const pending = document.createElement("span");
        pending.className = "origin-badge";
        pending.textContent = "Select to verify";
        badges.appendChild(pending);
      }

      top.append(title, badges);
      card.appendChild(top);

      if (allowQuiz && !state.answerKeyMode) {
        const options = document.createElement("div");
        options.className = "quiz-options";
        dim.options.forEach((opt) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "quiz-btn";
          btn.textContent = opt;
          if (state.quizSelections[dim.id] === opt) {
            btn.classList.add(opt === item.label ? "is-correct" : "is-wrong");
          }
          btn.addEventListener("click", () => {
            state.quizSelections[dim.id] = opt;
            renderTestSuite();
          });
          options.appendChild(btn);
        });
        card.appendChild(options);
      }

      if (revealed) {
        const p = document.createElement("p");
        p.className = "dim-justification";
        p.textContent = item.justification;
        card.appendChild(p);

        if (item.steps && item.steps.length > 0) {
          const steps = document.createElement("div");
          steps.className = "dim-steps";
          item.steps.forEach((stepText, sIdx) => {
            const line = document.createElement("div");
            line.innerHTML = `<strong>Step ${sIdx + 1}:</strong> ${escapeHtml(stepText)}`;
            steps.appendChild(line);
          });
          card.appendChild(steps);
        }
      }

      gridEl.appendChild(card);
    });
  }

  // Section 4: Export Report
  function renderReportSection() {
    reportPreviewContainer.innerHTML = "";
    const presetOrder = ["chess", "driving", "crossword", "vacuum", "ambiguous"];

    presetOrder.forEach((key, idx) => {
      const p = DATA.presets[key];
      reportPreviewContainer.appendChild(
        buildReportBlock(`0${idx + 1}. ${p.title}`, p.diagnostic.tag, p.description, p.classifications)
      );
    });

    const hasCustom =
      state.customText.trim().length > 0 || Object.keys(state.selectedChips).length > 0;
    const customRes = state.lastCustomResult;
    const customDesc = hasCustom
      ? state.customText.trim() || "Classified via quick attribute toggles and assumption rules."
      : "No custom text entered yet — showing current Assumption Mode baseline.";

    reportPreviewContainer.appendChild(
      buildReportBlock("06. Custom Classifier Run", customRes.diagnostic.tag, customDesc, customRes.classifications)
    );

    if (state.historyRuns.length > 0) {
      reportPreviewContainer.appendChild(buildHistoryBlock(state.historyRuns));
    }
  }

  function buildReportBlock(title, tag, description, classifications) {
    const block = document.createElement("article");
    block.className = "report-block";

    const head = document.createElement("div");
    head.className = "report-block-head";
    head.innerHTML = `<h3>${escapeHtml(title)}</h3><span class="origin-badge is-key">${escapeHtml(tag)}</span>`;

    const desc = document.createElement("p");
    desc.className = "sub-note";
    desc.textContent = description;

    const table = document.createElement("table");
    table.className = "report-table";
    table.innerHTML = `<thead><tr><th>Dimension</th><th>Classification</th><th>Source</th><th>Justification</th></tr></thead>`;
    const tbody = document.createElement("tbody");

    DATA.dimensions.forEach((dim) => {
      const c = classifications[dim.id];
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${escapeHtml(dim.name)}</td>
        <td><span class="answer-badge">${escapeHtml(c.label)}</span></td>
        <td><span class="mono-chip">${escapeHtml(c.source)}</span></td>
        <td>${escapeHtml(c.justification)}</td>
      `;
      tbody.appendChild(tr);
    });

    table.appendChild(tbody);
    block.append(head, desc, table);
    return block;
  }

  function buildHistoryBlock(runs) {
    const block = document.createElement("article");
    block.className = "report-block";

    const head = document.createElement("div");
    head.className = "report-block-head";
    head.innerHTML = `<h3>Saved Classification History (SQLite)</h3><span class="origin-badge is-key">${runs.length} saved</span>`;

    const table = document.createElement("table");
    table.className = "report-table";
    table.innerHTML = `<thead><tr><th>Run</th><th>Description</th><th>Diagnostic</th><th>Summary Labels</th></tr></thead>`;
    const tbody = document.createElement("tbody");

    runs.slice(0, 8).forEach((run) => {
      const labels = DATA.dimensions.map((d) => run.classifications[d.id]?.label || "-").join(" · ");
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>#${run.id}</td>
        <td>${escapeHtml((run.description || "(Quick toggles only)").slice(0, 90))}</td>
        <td><span class="mono-chip">${escapeHtml(run.diagnostic?.tag || "")}</span></td>
        <td>${escapeHtml(labels)}</td>
      `;
      tbody.appendChild(tr);
    });

    table.appendChild(tbody);
    block.append(head, table);
    return block;
  }

  function buildMarkdownReportLocal() {
    const lines = ["# AI-Based Environment Classification Report (Problem Statement 6)", ""];
    const presetOrder = ["chess", "driving", "crossword", "vacuum", "ambiguous"];

    presetOrder.forEach((key, idx) => {
      const p = DATA.presets[key];
      lines.push(`## ${idx + 1}. ${p.title}`);
      lines.push(`- **Description:** ${p.description}`);
      lines.push(`- **Diagnostic:** ${p.diagnostic.tag} — ${p.diagnostic.summary}`);
      DATA.dimensions.forEach((dim) => {
        const c = p.classifications[dim.id];
        lines.push(`- **${dim.name}:** \`${c.label}\` (${c.source}) — ${c.justification}`);
      });
      lines.push("");
    });

    const customRes = state.lastCustomResult;
    lines.push("## 6. Custom Classifier Run");
    lines.push(`- **Input:** ${state.customText.trim() || "(No custom text entered; quick toggles/defaults applied)"}`);
    lines.push(`- **Ambiguity / Assumptions:** ${state.assumptionMode ? "Enabled" : "Disabled"}`);
    lines.push(`- **Diagnostic:** ${customRes.diagnostic.tag} — ${customRes.diagnostic.description}`);
    DATA.dimensions.forEach((dim) => {
      const c = customRes.classifications[dim.id];
      lines.push(`- **${dim.name}:** \`${c.label}\` (${c.source}) — ${c.justification}`);
    });

    return lines.join("\n");
  }

  async function copyReportToClipboard() {
    let report = "";
    try {
      const res = await fetch(`${API_BASE}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          preset_ids: ["chess", "driving", "crossword", "vacuum", "ambiguous"],
          custom_run: {
            description: state.customText.trim(),
            ambiguity_check: state.assumptionMode,
            ...state.lastCustomResult
          }
        })
      });
      if (!res.ok) throw new Error("Export endpoint unavailable");
      const data = await res.json();
      report = data.markdown || buildMarkdownReportLocal();
    } catch {
      report = buildMarkdownReportLocal();
    }

    try {
      await navigator.clipboard.writeText(report);
      showToast("Classification report copied to clipboard.");
    } catch {
      const temp = document.createElement("textarea");
      temp.value = report;
      document.body.appendChild(temp);
      temp.select();
      document.execCommand("copy");
      document.body.removeChild(temp);
      showToast("Classification report copied to clipboard.");
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove("is-visible");
    }, 2500);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  init();
})();
