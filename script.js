import { openaiConfig } from "bootstrap-llm-provider";
import { html, render } from "lit-html";
import saveform from "saveform";
import { FlowGallery, getResponsiveNodeMetrics } from "./flowchart.js";
import { CONFIG, DEFAULT_LLM_BASE_URL, LLM_STORAGE_KEY, TONE_CLASSES } from "./config.js";
import { $, debounce, getMockData, normalizeFlowElements, requestFlowFromLLM } from "./utils.js";

const statusEl = $("#flow-status");
const demoCardsEl = $("#demo-cards");
const promptInput = $("#promptInput");
const generateBtn = $("#generateBtn");
const settingsForm = $("#settings-form");
const settingsResetBtn = $("#settingsReset");
const modelInput = $("#llmModelSetting");
const flowUploadInput = $("#flowUpload");
const configureLlmBtn = $("#configure-llm");
const flowGalleryEl = $("#flow-gallery");
const flowEmptyStateEl = $("#flow-empty-state");
const flowCardTemplate = $("#flow-card-template");
const uploadSummaryEl = $("#uploadSummary");

const state = {
  uploadedFlow: null,
  responsiveMetrics: getResponsiveNodeMetrics(),
  orientation: "horizontal",
  llmConfig: getStoredLlmConfig(),
  settingsStore: null,
  gallery: null,
};

init().catch((error) => {
  console.error("Failed to boot demo", error);
  setStatus(error.message || "Unable to boot demo", "error");
});

async function init() {
  hydrateCopy();
  setupDemoCards(CONFIG.demos || []);
  state.settingsStore = saveform("#settings-form", { prefix: "agentFlow_", dropEmpty: true });
  hydrateSettingsFromConfig();
  setupEventListeners();
  state.orientation = getSettings().layoutOrientation || state.orientation;
  state.gallery = new FlowGallery({
    template: flowCardTemplate,
    galleryEl: flowGalleryEl,
    emptyStateEl: flowEmptyStateEl,
  });
  renderFlow((promptInput?.value || CONFIG.defaults?.prompt || "construction").toLowerCase());
}

function hydrateCopy() {
  const { title, subtitle, narrative } = CONFIG;
  $("#app-title").textContent = title || "Agent Flowchart Builder";
  document.title = title || "Agent Flowchart Builder";
  $("#app-subtitle").textContent = subtitle || "Generate agent workflows from any prompt.";
  const narrativeText = Array.isArray(narrative) ? narrative : [narrative || "Sketch orchestrations from a single text prompt."];
  render(narrativeText.map((copy) => html`<p class="mb-2">${copy}</p>`), $("#app-narrative"));
}

function setupDemoCards(demos) {
  if (!demoCardsEl) return;
  if (!demos.length) {
    demoCardsEl.classList.add("d-none");
    return;
  }
  render(
    demos.map(
      ({ icon, title, body, prompt }) => html`
        <div class="col-md-4 col-lg-3">
          <div class="card demo-card h-100 text-center">
            <div class="card-body d-flex flex-column">
              <div class="mb-3"><i class="${icon} display-5 text-primary" aria-hidden="true"></i></div>
              <h6 class="card-title h5 mb-2">${title}</h6>
              <p class="card-text">${body}</p>
              <button class="mt-auto btn btn-outline-primary" data-demo-prompt=${prompt}>Load Prompt</button>
            </div>
          </div>
        </div>`,
    ),
    demoCardsEl,
  );
}

function hydrateSettingsFromConfig() {
  const defaults = CONFIG.defaults || {};
  if (promptInput && !promptInput.value) promptInput.value = defaults.prompt || "construction";
  if (settingsForm) {
    const maxNodes = settingsForm.querySelector("#maxNodes");
    const layout = settingsForm.querySelector("#layoutOrientation");
    if (maxNodes && !maxNodes.value) maxNodes.value = defaults.maxNodes || 8;
    if (layout && !layout.value) layout.value = defaults.orientation || "horizontal";
    if (modelInput && !modelInput.value) modelInput.value = defaults.model || "gpt-4.1-mini";
  }
  renderUploadSummary();
}

function setupEventListeners() {
  demoCardsEl?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-demo-prompt]");
    if (!button) return;
    if (promptInput) promptInput.value = button.getAttribute("data-demo-prompt");
    renderFlow(promptInput.value.toLowerCase());
  });

  generateBtn?.addEventListener("click", (event) => {
    event.preventDefault();
    renderFlow((promptInput?.value || "").toLowerCase());
  });

  promptInput?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      renderFlow((promptInput?.value || "").toLowerCase());
    }
  });

  window.addEventListener(
    "resize",
    debounce(() => updateResponsiveNodeStyle(false), 200),
  );

  configureLlmBtn?.addEventListener("click", async () => {
    const creds = await openaiConfig({
      show: true,
      baseUrl: state.llmConfig?.baseUrl || DEFAULT_LLM_BASE_URL,
      apiKey: state.llmConfig?.apiKey || "",
      model: getSettings().model,
    });
    if (!creds) return;
    state.llmConfig = {
      baseUrl: creds.baseUrl || state.llmConfig.baseUrl,
      apiKey: creds.apiKey || state.llmConfig.apiKey,
    };
    saveLlmConfig(state.llmConfig);
    setStatus("LLM credentials saved locally.", "success");
  });

  settingsForm?.addEventListener("change", () => {
    state.settingsStore?.save();
    state.orientation = getSettings().layoutOrientation || "horizontal";
    state.gallery?.forEach((card) => card.updateMetrics(state.responsiveMetrics, state.orientation));
  });

  settingsResetBtn?.addEventListener("click", () => {
    state.settingsStore?.clear();
    settingsForm?.reset();
    hydrateSettingsFromConfig();
    state.uploadedFlow = null;
    if (flowUploadInput) flowUploadInput.value = "";
    state.orientation = getSettings().layoutOrientation || "horizontal";
    state.gallery?.forEach((card) => card.updateMetrics(state.responsiveMetrics, state.orientation));
  });

  flowUploadInput?.addEventListener("change", handleFlowUpload);
}

async function renderFlow(rawPrompt) {
  const prompt = rawPrompt?.trim() || CONFIG.defaults?.prompt || "construction";
  if (!prompt) return;
  if (!state.gallery) return;

  const card = state.gallery.createCard(prompt, state.responsiveMetrics, state.orientation);
  card.setLoading(true);
  card.scrollIntoView();
  toggleGenerateButton(true);

  try {
    setStatus("Generating flow...", "info");
    let data;
    if (state.uploadedFlow?.length) {
      data = state.uploadedFlow.map((element) => ({ ...element, data: { ...element.data } }));
      data.__source = "upload";
    } else {
      data = await generateFlowData(prompt);
    }

    if (!data || !data.length) {
      setStatus("LLM returned no steps. Falling back to mock flow.", "error");
      data = getMockData(prompt);
    }

    await card.renderElements(data);
    if (data.__source === "llm") {
      setStatus("Flow generated via connected LLM.", "success");
      card.setMeta("LLM result");
    } else if (data.__source === "upload") {
      setStatus("Flow rendered from uploaded JSON.", "info");
      card.setMeta("Uploaded JSON");
    } else {
      setStatus("Flow generated from mock template.", "muted");
      card.setMeta("Mock template");
    }
  } catch (error) {
    console.error(error);
    setStatus(error.message || "Unable to generate flow. Showing mock data instead.", "error");
    const fallback = getMockData(prompt);
    await card.renderElements(fallback);
    card.setMeta("Mock template");
  } finally {
    card.setLoading(false);
    toggleGenerateButton(false);
  }
}

async function generateFlowData(prompt) {
  const config = getLlmConfig();
  if (config.baseUrl && config.apiKey) {
    try {
      setStatus(`Contacting LLM at ${config.baseUrl} ...`, "info");
      const llmData = await requestFlowFromLLM(prompt, config, getSettings());
      if (llmData?.length) {
        llmData.__source = "llm";
        return llmData;
      }
    } catch (error) {
      console.warn("LLM request failed, falling back to mock data.", error);
      setStatus(`LLM request failed: ${error.message || error}`, "error");
    }
  }
  return getMockData(prompt);
}

function handleFlowUpload(event) {
  const file = event.target.files[0];
  if (!file) {
    state.uploadedFlow = null;
    renderUploadSummary("No file selected.");
    return;
  }
  file
    .text()
    .then((text) => {
      const parsed = JSON.parse(text);
      const normalized = normalizeFlowElements(parsed);
      if (!normalized.length) throw new Error("No nodes or edges detected.");
      normalized.__source = "upload";
      state.uploadedFlow = normalized;
      renderUploadSummary(`Ready: ${file.name} (${normalized.length} elements)`);
    })
    .catch((error) => {
      state.uploadedFlow = null;
      renderUploadSummary(`Upload failed: ${error.message}`, "error");
    });
}

function toggleGenerateButton(disabled) {
  if (generateBtn) generateBtn.disabled = disabled;
}

function setStatus(message, tone = "muted") {
  if (!statusEl) return;
  render(html`<span class=${TONE_CLASSES[tone] || TONE_CLASSES.muted}>${message || ""}</span>`, statusEl);
}

function renderUploadSummary(message = "Upload JSON to override LLM + mock flows.", tone = "muted") {
  if (!uploadSummaryEl) return;
  render(html`<span class=${TONE_CLASSES[tone] || TONE_CLASSES.muted}>${message}</span>`, uploadSummaryEl);
}

function updateResponsiveNodeStyle(forced) {
  const latest = getResponsiveNodeMetrics();
  const changed =
    forced ||
    latest.fontSize !== state.responsiveMetrics.fontSize ||
    latest.textMaxWidth !== state.responsiveMetrics.textMaxWidth ||
    latest.padding !== state.responsiveMetrics.padding ||
    latest.spacingFactor !== state.responsiveMetrics.spacingFactor;
  if (!changed) return;
  state.responsiveMetrics = latest;
  state.gallery?.forEach((card) => card.updateMetrics(state.responsiveMetrics, state.orientation));
}

function getLlmConfig() {
  return {
    baseUrl: state.llmConfig?.baseUrl || DEFAULT_LLM_BASE_URL,
    apiKey: state.llmConfig?.apiKey || "",
  };
}

function getStoredLlmConfig() {
  try {
    const stored = JSON.parse(localStorage.getItem(LLM_STORAGE_KEY) || "{}");
    return {
      baseUrl: stored?.baseUrl || DEFAULT_LLM_BASE_URL,
      apiKey: stored?.apiKey || "",
    };
  } catch (error) {
    console.warn("Unable to read saved LLM config", error);
    return { baseUrl: DEFAULT_LLM_BASE_URL, apiKey: "" };
  }
}

function saveLlmConfig(config) {
  try {
    localStorage.setItem(LLM_STORAGE_KEY, JSON.stringify(config));
  } catch (error) {
    console.warn("Unable to persist LLM config", error);
  }
}

function getSettings() {
  if (!settingsForm) {
    return {
      maxNodes: 8,
      layoutOrientation: state.orientation || "horizontal",
      model: CONFIG.defaults?.model || "gpt-4.1-mini",
    };
  }
  const formData = new FormData(settingsForm);
  return {
    maxNodes: Number(formData.get("maxNodes") || 8),
    layoutOrientation: formData.get("layoutOrientation") || state.orientation || "horizontal",
    model: (formData.get("model") || CONFIG.defaults?.model || "gpt-4.1-mini").toString(),
  };
}

