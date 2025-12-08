export const CONFIG = {
    title: "Agent Flowchart Builder",
    subtitle: "Prototype multi-agent workflows from a single text prompt.",
    narrative: [
        "This demo mirrors modern agent-builder flows. Type a topic, optionally wire an OpenAI-compatible endpoint, and Cytoscape will animate the resulting plan node-by-node.",
        "Bring your own JSON to bypass the LLM, or click one of the starter cards below to replay popular scenarios."
    ],
    defaults: {
        prompt: "construction",
        baseUrl: "https://llmfoundry.straive.com/openai/v1",
        model: "gpt-4.1-mini",
        maxNodes: 8,
        orientation: "horizontal"
    },
    demos: [
        {
            icon: "bi bi-building-gear",
            title: "Construction Planner",
            body: "Expands contractor prompts into a site-to-handover workflow.",
            prompt: "construction"
        },
        {
            icon: "bi bi-diagram-3",
            title: "Agent Handoff",
            body: "Shows research, reasoning, and specialist branches that converge.",
            prompt: "multi-agent reasoning"
        },
        {
            icon: "bi bi-rocket-takeoff",
            title: "Launch Playbook",
            body: "Outlines a go-to-market flow with parallel tracks.",
            prompt: "product launch go to market"
        }
    ]
};

export const DEFAULT_LLM_BASE_URL = "https://llmfoundry.straive.com/openai/v1";
export const LLM_STORAGE_KEY = "agentFlow.llmConfig";
export const TONE_CLASSES = { info: "text-info", error: "text-danger", success: "text-success", muted: "text-muted" };
