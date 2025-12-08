import { DEFAULT_LLM_BASE_URL } from "./config.js";

export const $ = (selector, el = document) => el.querySelector(selector);

export function debounce(fn, wait) {
    let timeout;
    return function (...args) {
        clearTimeout(timeout);
        timeout = setTimeout(() => fn.apply(this, args), wait);
    };
}

export function getMockData(keyword = "") {
    if (keyword.includes("construction") || keyword.includes("build")) {
        return [
            { data: { id: "a", label: "Site Survey" } },
            { data: { id: "b", label: "Excavation" } },
            { data: { id: "c", label: "Foundation" } },
            { data: { id: "d", label: "Framing" } },
            { data: { id: "e", label: "Plumbing" } },
            { data: { id: "f", label: "Electrical" } },
            { data: { id: "g", label: "Finishing" } },
            { data: { source: "a", target: "b" } },
            { data: { source: "b", target: "c" } },
            { data: { source: "c", target: "d" } },
            { data: { source: "d", target: "e" } },
            { data: { source: "d", target: "f" } },
            { data: { source: "e", target: "g" } },
            { data: { source: "f", target: "g" } },
        ];
    }
    return [
        { data: { id: "start", label: "Start Prompt" } },
        { data: { id: "agentA", label: "Agent A Processing" } },
        { data: { id: "agentB", label: "Agent B Review" } },
        { data: { id: "research", label: "Parallel Research" } },
        { data: { id: "implementation", label: "Implementation Path" } },
        { data: { id: "merge", label: "Merge Insights" } },
        { data: { id: "final", label: "Final Output" } },
        { data: { source: "start", target: "agentA" } },
        { data: { source: "start", target: "research" } },
        { data: { source: "agentA", target: "agentB" } },
        { data: { source: "research", target: "implementation" } },
        { data: { source: "agentB", target: "merge" } },
        { data: { source: "implementation", target: "merge" } },
        { data: { source: "merge", target: "final" } },
    ];
}

export function normalizeFlowElements(parsed) {
    if (!parsed) return [];

    if (Array.isArray(parsed)) {
        const cytoscapeElements = parsed.filter((element) => {
            const data = element && element.data;
            return data && (data.id || (data.source && data.target));
        });
        if (cytoscapeElements.length) return cytoscapeElements;
    }

    let nodes = [];
    let edges = [];

    if (Array.isArray(parsed.nodes)) nodes = parsed.nodes;
    else if (parsed.data && Array.isArray(parsed.data.nodes)) nodes = parsed.data.nodes;
    else if (parsed.graph && Array.isArray(parsed.graph.nodes)) nodes = parsed.graph.nodes;

    if (Array.isArray(parsed.edges)) edges = parsed.edges;
    else if (parsed.data && Array.isArray(parsed.data.edges)) edges = parsed.data.edges;
    else if (parsed.graph && Array.isArray(parsed.graph.edges)) edges = parsed.graph.edges;
    else if (Array.isArray(parsed.links)) edges = parsed.links;
    else if (Array.isArray(parsed.connections)) edges = parsed.connections;

    if (!nodes.length && Array.isArray(parsed.elements)) {
        nodes = parsed.elements.map((element) => (element?.data?.id ? { id: element.data.id, label: element.data.label } : null)).filter(Boolean);
        edges = parsed.elements
            .map((element) => (element?.data?.source && element.data.target ? { source: element.data.source, target: element.data.target } : null))
            .filter(Boolean);
    }

    const cyNodes = nodes
        .filter((node) => node && node.id && node.label)
        .map((node) => ({ data: { id: String(node.id), label: String(node.label) } }));
    const cyEdges = edges
        .filter((edge) => edge && edge.source && edge.target)
        .map((edge) => ({ data: { source: String(edge.source), target: String(edge.target) } }));
    return cyNodes.concat(cyEdges);
}

export function extractJsonPayload(content) {
    if (content && typeof content === "object" && !Array.isArray(content)) {
        if (Array.isArray(content.nodes) || Array.isArray(content.edges) || Array.isArray(content.elements)) {
            return content;
        }
        if (typeof content.text === "string") content = content.text;
        else if (typeof content.content === "string") content = content.content;
    } else if (Array.isArray(content)) {
        content = content
            .map((segment) => {
                if (!segment) return "";
                if (typeof segment === "string") return segment;
                if (typeof segment === "object") {
                    if (typeof segment.text === "string") return segment.text;
                    if (typeof segment.content === "string") return segment.content;
                }
                return "";
            })
            .filter((segment) => segment && segment.trim().length)
            .join("\n");
    }

    if (typeof content !== "string") return content || {};
    let trimmed = content.trim();
    if (trimmed.startsWith("```")) {
        trimmed = trimmed.replace(/^```(?:json)?/i, "");
        if (trimmed.endsWith("```")) trimmed = trimmed.slice(0, -3);
    }
    trimmed = trimmed.trim();
    return JSON.parse(trimmed);
}

export async function requestFlowFromLLM(topic, config, settings) {
    const baseUrl = (config.baseUrl || DEFAULT_LLM_BASE_URL).replace(/\/$/, "");
    const url = `${baseUrl}/chat/completions`;
    const model = settings.model || "gpt-4.1-mini";
    const maxNodes = Math.max(3, Math.min(settings.maxNodes || 8, 12));
    const orientation = settings.layoutOrientation === "vertical" ? "top-to-bottom" : "left-to-right";

    const systemPrompt = [
        "You generate flowcharts as JSON for Cytoscape.",
        'Return an object with "nodes" and "edges". Nodes look like {"id":"unique","label":"Readable label"}.',
        'Edges look like {"source":"nodeId","target":"nodeId"} and may branch or converge to form a network.',
        `Include up to ${maxNodes} nodes that reflect the user prompt, encourage parallel branches, and finish with a terminal node.`,
        `Structure the flow so it reads ${orientation}.`,
        "Respond with JSON only, no prose, and ensure the payload parses without modification.",
    ].join(" ");

    const body = {
        model,
        messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: `Create a hierarchical process for: ${topic}` },
        ],
        stream: false,
    };

    const response = await fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify(body),
    });

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`LLM error: ${response.status} ${response.statusText} - ${errorText}`);
    }

    const payload = await response.json();
    const choice = payload?.choices?.[0];
    let content = choice?.message?.content || choice?.delta?.content || choice?.message?.text;

    if (Array.isArray(content)) {
        content = content
            .map((segment) => {
                if (!segment) return "";
                if (typeof segment === "string") return segment;
                if (typeof segment === "object") return segment.text || segment.content || "";
                return "";
            })
            .join("\n");
    }

    if (typeof content === "object") {
        if (content.text) content = content.text;
        else if (content.content) content = content.content;
    }

    if (!content || (typeof content === "string" && !content.trim())) {
        throw new Error("LLM response has empty content.");
    }

    const parsed = extractJsonPayload(content);
    return normalizeFlowElements(parsed);
}
