# Agent Flowchart Builder

Agent Flowchart Builder is a pure front-end demo that mirrors modern multi-agent POCs. Type any prompt, optionally connect an OpenAI-compatible `/chat/completions` endpoint, and watch Cytoscape animate the resulting workflow node-by-node. If the LLM call fails or you prefer working offline, curated mock templates (and your own uploaded JSON) keep the experience consistent.

## Features
- Demo ready: Narrative copy, starter cards, and persisted settings come from `config.json`, so you can tweak the story without touching code.
- Optional LLM integration: Use the navbar **Configure LLM** button for base URL + API key, and set the model inside the Flow Settings card. Requests hit `POST {baseUrl}/chat/completions` expecting JSON `{nodes, edges}`.
- Self-serve data: Upload your own nodes/edges JSON, or rely on responsive mock flows that maintain the existing paddings and layout widths.
- Multi-run gallery: Every generation spawns a new Cytoscape card appended at the bottom, so earlier flows stay visible for comparison.
- Responsive Cytoscape canvas: Rounded rectangles, gradient nodes, animated breadth-first layout, and dark-mode aware shell.
- State persistence: `saveform` keeps the Flow Settings (max nodes, orientation, model, uploads) in sync with what you last tried.

## Project Structure
```
.
|-- index.html   # Bootstrap shell, navbar/dark toggle, demo cards, settings panel
|-- config.json  # Titles, narrative, starter prompts, defaults for models/orientation
|-- script.js    # ES module that wires Cytoscape, lit-html UI, saveform persistence
`-- README.md    # This guide
```

## Running Locally
1. Clone or download this folder.
2. Open `index.html` in any modern browser (Chrome, Edge, Firefox, Safari). A static server (`npx serve`) avoids stricter `file://` CORS rules, but the app works without one.
3. Click one of the demo cards or type your own prompt, then press **Generate Flowchart**.

## Optional LLM Configuration
1. Click the **Configure LLM** button in the navbar (powered by `bootstrap-llm-provider`).
2. Provide:
   - **Base URL** – default `https://llmfoundry.straive.com/openai/v1`
   - **API Key** – stored only in your browser via `localStorage`
3. Pick the desired **Model** from the Flow Settings card (it persists with `saveform`).

During generation the app calls `POST {baseUrl}/chat/completions` with a system prompt that requests Cytoscape-ready JSON. Parsed nodes/edges stream into Cytoscape; if the payload is empty or invalid, the UI falls back to mock data without changing the layout.

## Settings, Uploads, and Persistence
- **Flow Settings** (collapsible card) lets you set the max node count, preferred orientation, LLM model, and optionally upload your own `nodes/edges` JSON. Uploads never leave the browser.
- The settings form uses `saveform`, so the last good configuration loads automatically on refresh. Use the Reset button to clear local storage.
- Dark mode, navbar controls, and every Cytoscape card respect the existing widths and paddings from the original implementation, so screenshots and embeds still line up.

## Customization Tips
- Edit `config.json` to change titles, subtitle, narrative copy, demo cards, or default values.
- Adjust Cytoscape styling inside `script.js -> initCy()` if you want different colors, shapes, or animations.
- Extend `getMockData()` with additional fallback flows that match your domain.

## License
Provided as-is for demos and experiments. Adapt it freely for your own internal or client-ready presentations.
