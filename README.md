# Agent Flowchart Generator

Interactive single-page tool for visualizing multi-agent workflows. Users enter a prompt, optionally wire an OpenAI-compatible endpoint, and watch Cytoscape animate the resulting process graph node by node. The UI mirrors modern agent-builder demos but runs entirely client-side, so credentials never leave the browser.

## Features

- **LLM-backed flow creation** – Configure any OpenAI-compatible `/chat/completions` endpoint (URL, API key, model). If the call succeeds, the flow derives directly from the model response; otherwise, curated mock templates fill in.
- **Animated Cytoscape rendering** – Nodes fade in sequentially with a horizontal breadth-first layout, rounded rectangles, and responsive typography that scales across devices.
- **Full-width, immersive canvas** – The graph stretches edge-to-edge, auto-fits after generation, and the page scrolls into view so users immediately see the latest flow.
- **Local persistence** – LLM settings are stored in `localStorage`, allowing rapid iteration without re-entering credentials.
- **Helpful diagnostics** – Status banner reports request progress/errors, while the console prints raw LLM payloads for debugging malformed outputs.

## Project Structure

```
.
├── index.html      # Bootstrap-based UI shell and Cytoscape container
├── script.js       # Core logic: config persistence, LLM calls, graph rendering
└── README.md       # This document
```

No bundler is required; everything runs as plain static assets.

## Running Locally

1. **Clone or download** this folder.
2. **Open `index.html`** in any modern browser (Chrome, Edge, Firefox, Safari). Because the app is pure front-end, a local web server is optional but helpful (e.g., `npx serve`).

That’s it—once loaded, you can type a prompt and click **Generate Flowchart**.

## Optional LLM Configuration

1. Expand the **LLM Configuration** card.
2. Provide:
   - **Base URL** – e.g., `https://api.openai.com/v1` or a self-hosted compatible endpoint.
   - **API Key** – kept only in `localStorage`.
   - **Model** – any chat completion model ID the endpoint supports.
3. Click **Save Settings**.

During generation the app will:

- Attempt to call `POST {baseUrl}/chat/completions` with the provided key/model.
- Expect the model to return JSON containing `nodes` and `edges` arrays that match the Cytoscape schema noted in `script.js`.
- Fall back to mock data if the response is empty, invalid JSON, or the request fails.

Clear settings via the **Clear** button if you need to remove stored credentials.

## Customization Tips

- **Mock templates** – Edit `getMockData` in `script.js` to add domain-specific fallback flows.
- **Styling** – Adjust the Cytoscape style section near the top of `script.js` for colors, shapes, or animation timing.
- **Layout behavior** – Modify `layoutOptions` or the `transform` hook if you prefer vertical orientation or different spacing.

## Troubleshooting

- **Empty flow but “LLM configuration” status** – Check the browser console for payload logs. The LLM may have returned invalid JSON or hit a token limit.
- **Nothing renders** – Ensure Cytoscape loads (network tab) and that `script.js` isn’t blocked. Running from `file://` can restrict `fetch`; use a local server if LLM calls fail due to CORS.
- **Credential safety** – All secrets stay in the browser. Clear storage (or use guest mode) if you’re on a shared machine.

## License

This project is provided as-is for experimentation and demo purposes. Adapt or extend it to suit your workflow tooling. Contributions and suggestions are welcome! 😊
