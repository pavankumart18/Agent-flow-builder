document.addEventListener('DOMContentLoaded', function () {
    var responsiveMetrics = getResponsiveNodeMetrics();

    var cy = cytoscape({
        container: document.getElementById('cy-container'),
        style: [
            {
                selector: 'node',
                style: {
                    'background-color': '#4A90E2',
                    'background-gradient-stop-colors': '#4A90E2 #357ABD',
                    'background-gradient-direction': 'to-bottom-right',
                    'border-width': 3,
                    'border-color': '#2C5F8D',
                    'border-style': 'solid',
                    'shape': 'round-rectangle',
                    'label': 'data(label)',
                    'text-valign': 'center',
                    'text-halign': 'center',
                    'color': '#ffffff',
                    'text-outline-width': 1,
                    'text-outline-color': '#1a1a1a',
                    'text-outline-opacity': 0.3,
                    'width': function(ele) {
                        var label = ele.data('label') || '';
                        var padding = responsiveMetrics.padding * 2;
                        var perChar = responsiveMetrics.fontSize * 0.75;
                        var estimated = label.length * perChar + padding;
                        var maxContentWidth = responsiveMetrics.textMaxWidth + padding;
                        return Math.max(160, Math.min(estimated, maxContentWidth));
                    },
                    'height': function(ele) {
                        var label = ele.data('label') || '';
                        var charsPerLine = Math.max(1, Math.floor((responsiveMetrics.textMaxWidth) / (responsiveMetrics.fontSize * 0.6)));
                        var estimatedLines = Math.ceil(label.length / charsPerLine) || 1;
                        return Math.max(70, estimatedLines * (responsiveMetrics.fontSize * 1.8) + responsiveMetrics.padding);
                    },
                    'padding': responsiveMetrics.padding + 'px',
                    'font-family': 'Segoe UI, -apple-system, BlinkMacSystemFont, sans-serif',
                    'font-size': responsiveMetrics.fontSize + 'px',
                    'font-weight': '600',
                    'text-wrap': 'wrap',
                    'text-max-width': responsiveMetrics.textMaxWidth + 'px',
                    'text-margin-y': 0,
                    'overlay-opacity': 0
                }
            },
            {
                selector: 'edge',
                style: {
                    'width': 3,
                    'line-color': '#4A90E2',
                    'target-arrow-color': '#2C5F8D',
                    'target-arrow-shape': 'triangle',
                    'target-arrow-fill': 'filled',
                    'arrow-scale': 1.5,
                    'curve-style': 'bezier',
                    'opacity': 1,
                    'line-style': 'solid',
                    'source-endpoint': 'outside-to-node',
                    'target-endpoint': 'outside-to-node',
                    'target-distance-from-node': 5
                }
            }
        ],
        userZoomingEnabled: true,
        userPanningEnabled: true
    });

    var layoutOptions = {
        name: 'breadthfirst',
        directed: true,
        padding: 30,
        spacingFactor: responsiveMetrics.spacingFactor,
        avoidOverlap: true,
        nodeDimensionsIncludeLabels: true,
        animate: true,
        animationDuration: 650,
        transform: function (node, position) {
            // Swap axes so depth expands left-to-right instead of top-to-bottom
            return { x: position.y, y: position.x };
        }
    };

    function buildFlow(elements) {
        return new Promise(function (resolve) {
            var index = 0;
            var delay = 650;

            function addNext() {
                if (index >= elements.length) {
                    fitToFlow();
                    toggleButton(false);
                    resolve();
                    return;
                }

                cy.add(elements[index]);
                cy.layout(layoutOptions).run();
                index += 1;
                setTimeout(addNext, delay);
            }

            if (elements.length === 0) {
                toggleButton(false);
                resolve();
                return;
            }

            addNext();
        });
    }

    function fitToFlow() {
        cy.fit(cy.elements(), 80);
        var currentZoom = cy.zoom();
        if (currentZoom < 0.4) {
            cy.zoom(0.4);
            cy.center(cy.elements());
        } else {
            cy.center(cy.elements());
        }
    }

    function toggleButton(disabled) {
        var button = document.getElementById('generateBtn');
        if (button) {
            button.disabled = disabled;
        }
    }

    var statusElement = document.getElementById('flow-status');
    var loadingOverlay = document.getElementById('cy-loading');
    var flowCard = document.getElementById('flowCard');
    var DEFAULT_LLM_BASE_URL = 'https://llmfoundry.straive.com/openai/v1';

    function setStatus(message, tone) {
        if (!statusElement) return;
        statusElement.textContent = message || '';
        statusElement.classList.remove('text-muted', 'text-danger', 'text-success');
        if (tone === 'error') {
            statusElement.classList.add('text-danger');
        } else if (tone === 'success') {
            statusElement.classList.add('text-success');
        } else {
            statusElement.classList.add('text-muted');
        }
    }

    function setLoadingState(isLoading) {
        if (!loadingOverlay) return;
        loadingOverlay.style.display = isLoading ? 'flex' : 'none';
    }

    function scrollFlowIntoView() {
        var target = flowCard || document.getElementById('cy-container');
        if (!target) return;
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    function updateResponsiveNodeStyle(forced) {
        var latest = getResponsiveNodeMetrics();
        var hasChanged = forced
            || latest.fontSize !== responsiveMetrics.fontSize
            || latest.textMaxWidth !== responsiveMetrics.textMaxWidth
            || latest.padding !== responsiveMetrics.padding
            || latest.spacingFactor !== responsiveMetrics.spacingFactor;

        if (!hasChanged) return;

        responsiveMetrics = latest;
        layoutOptions.spacingFactor = responsiveMetrics.spacingFactor;
        cy.style().selector('node').style({
            'font-size': responsiveMetrics.fontSize + 'px',
            'text-max-width': responsiveMetrics.textMaxWidth + 'px',
            'padding': responsiveMetrics.padding + 'px'
        }).update();
        cy.style().update();
        cy.layout(layoutOptions).run();
        fitToFlow();
    }

    window.addEventListener('resize', debounce(function () {
        updateResponsiveNodeStyle(false);
    }, 200));

    async function renderFlow(prompt) {
        toggleButton(true);
        setLoadingState(true);
        scrollFlowIntoView();
        cy.elements().remove();
        try {
            setStatus('Generating flow...', 'info');
            var data = await generateFlowData(prompt);
            if (!data || !data.length) {
                setStatus('LLM returned no steps. Falling back to mock flow.', 'error');
                data = getMockData(prompt);
            }
            await buildFlow(data);
            setStatus(data && data.__source === 'llm' ? 'Flow generated via LLM configuration.' : 'Flow generated from mock template.', data && data.__source === 'llm' ? 'success' : 'info');
        } catch (error) {
            console.error(error);
            setStatus(error.message || 'Unable to generate flow. Showing mock data instead.', 'error');
            var fallback = getMockData(prompt);
            await buildFlow(fallback);
        } finally {
            setLoadingState(false);
            toggleButton(false);
        }
    }

    document.getElementById('generateBtn').addEventListener('click', function () {
        var prompt = document.getElementById('promptInput').value.toLowerCase();
        renderFlow(prompt);
    });

    renderFlow(document.getElementById('promptInput').value.toLowerCase());

    var llmForm = document.getElementById('llm-config-form');
    var llmBaseUrlInput = document.getElementById('llmBaseUrl');
    var llmApiKeyInput = document.getElementById('llmApiKey');
    var llmModelInput = document.getElementById('llmModel');
    var llmSummary = document.getElementById('llmConfigSummary');
    var llmStorageKey = 'agentFlow.llmConfig';

    if (llmForm) {
        populateLlmConfig();
        llmForm.addEventListener('submit', function (event) {
            event.preventDefault();
            saveLlmConfig();
        });
    }

    var clearBtn = document.getElementById('llmClearBtn');
    if (clearBtn) {
        clearBtn.addEventListener('click', function () {
            localStorage.removeItem(llmStorageKey);
            if (llmBaseUrlInput) llmBaseUrlInput.value = DEFAULT_LLM_BASE_URL;
            if (llmApiKeyInput) llmApiKeyInput.value = '';
            if (llmModelInput) llmModelInput.value = '';
            updateLlmSummary({});
        });
    }

    async function generateFlowData(prompt) {
        var config = getSavedLlmConfig();
        if (config && config.baseUrl && config.apiKey && config.model) {
            try {
                setStatus('Contacting LLM at ' + config.baseUrl + ' ...', 'info');
                var llmData = await requestFlowFromLLM(prompt, config);
                if (llmData && llmData.length) {
                    llmData.__source = 'llm';
                    return llmData;
                }
            } catch (error) {
                console.warn('LLM request failed, falling back to mock data.', error);
                setStatus('LLM request failed: ' + (error.message || error), 'error');
            }
        }
        return getMockData(prompt);
    }

    function getMockData(keyword) {
        if (keyword.includes('construction') || keyword.includes('build')) {
            return [
                { data: { id: 'a', label: 'Site Survey' } },
                { data: { id: 'b', label: 'Excavation' } },
                { data: { id: 'c', label: 'Foundation' } },
                { data: { id: 'd', label: 'Framing' } },
                { data: { id: 'e', label: 'Plumbing' } },
                { data: { id: 'f', label: 'Electrical' } },
                { data: { id: 'g', label: 'Finishing' } },
                { data: { source: 'a', target: 'b' } },
                { data: { source: 'b', target: 'c' } },
                { data: { source: 'c', target: 'd' } },
                { data: { source: 'd', target: 'e' } },
                { data: { source: 'd', target: 'f' } },
                { data: { source: 'e', target: 'g' } },
                { data: { source: 'f', target: 'g' } }
            ];
        }
        return [
            { data: { id: 'start', label: 'Start Prompt' } },
            { data: { id: 'agentA', label: 'Agent A Processing' } },
            { data: { id: 'agentB', label: 'Agent B Review' } },
            { data: { id: 'research', label: 'Parallel Research' } },
            { data: { id: 'implementation', label: 'Implementation Path' } },
            { data: { id: 'merge', label: 'Merge Insights' } },
            { data: { id: 'final', label: 'Final Output' } },
            { data: { source: 'start', target: 'agentA' } },
            { data: { source: 'start', target: 'research' } },
            { data: { source: 'agentA', target: 'agentB' } },
            { data: { source: 'research', target: 'implementation' } },
            { data: { source: 'agentB', target: 'merge' } },
            { data: { source: 'implementation', target: 'merge' } },
            { data: { source: 'merge', target: 'final' } }
        ];
    }

    function getSavedLlmConfig() {
        var stored = {};
        try {
            stored = JSON.parse(localStorage.getItem(llmStorageKey) || '{}');
        } catch (error) {
            console.warn('Unable to parse LLM config', error);
        }
        if (!stored || typeof stored !== 'object') stored = {};
        if (!stored.baseUrl) stored.baseUrl = DEFAULT_LLM_BASE_URL;
        return stored;
    }

    function populateLlmConfig() {
        var stored = getSavedLlmConfig();

        if (llmBaseUrlInput) llmBaseUrlInput.value = stored.baseUrl || DEFAULT_LLM_BASE_URL;
        if (llmApiKeyInput && stored.apiKey) llmApiKeyInput.value = stored.apiKey;
        if (llmModelInput && stored.model) llmModelInput.value = stored.model;

        updateLlmSummary(stored);
    }

    function saveLlmConfig() {
        var config = {
            baseUrl: llmBaseUrlInput ? (llmBaseUrlInput.value.trim() || DEFAULT_LLM_BASE_URL) : DEFAULT_LLM_BASE_URL,
            apiKey: llmApiKeyInput ? llmApiKeyInput.value.trim() : '',
            model: llmModelInput ? llmModelInput.value.trim() : ''
        };
        localStorage.setItem(llmStorageKey, JSON.stringify(config));
        updateLlmSummary(config);
    }

    function updateLlmSummary(config) {
        if (!llmSummary) return;
        var hasData = config.baseUrl || config.apiKey || config.model;
        if (!hasData) {
            llmSummary.textContent = 'No LLM configuration saved yet. Pull defaults from config.json the way the reference app does.';
            return;
        }

        llmSummary.innerHTML = ''
            + '<strong>Current setup</strong><br>'
            + 'Base URL: ' + escapeHtml(config.baseUrl || 'n/a') + '<br>'
            + 'Model: ' + escapeHtml(config.model || 'n/a') + '<br>'
            + 'API Key stored locally' + (config.apiKey ? ' (' + (config.apiKey.length > 4 ? escapeHtml(config.apiKey.slice(0, 4) + '...') : 'set') + ')' : ' (not set)')
            + '<small class="d-block mt-2 text-muted">Mirror the agent-builder flow: capture credentials once, then reuse them for architect + specialist calls.</small>';
    }

    async function requestFlowFromLLM(topic, config) {
        var baseUrl = (config.baseUrl || '').replace(/\/$/, '');
        if (!baseUrl) throw new Error('Missing LLM base URL.');
        var url = baseUrl + '/chat/completions';
        var model = config.model || 'gpt-4o-mini';
        var systemPrompt = [
            'You generate flowcharts as JSON for Cytoscape.',
            'Return an object with "nodes" and "edges". Nodes must look like {"id":"unique","label":"Readable label"}.',
            'Edges must look like {"source":"nodeId","target":"nodeId"} and may branch or converge to form a network.',
            'Include up to 8 nodes that reflect the user prompt, encourage parallel branches when it makes sense, and finish with a terminal node.',
            'Respond with JSON only, no prose, and ensure the payload parses without modification.'
        ].join(' ');
        var body = {
            model: model,
            messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: 'Create a hierarchical process for: ' + topic }
            ],
            stream: false
        };
        var response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer ' + config.apiKey
            },
            body: JSON.stringify(body)
        });
        if (!response.ok) {
            var errorText = await response.text();
            throw new Error('LLM error: ' + response.status + ' ' + response.statusText + ' - ' + errorText);
        }
        var payload = await response.json();
        var choice = payload?.choices?.[0];
        
        // Check for content in various possible locations
        var content = choice?.message?.content;
        if (!content && choice?.delta?.content) {
            content = choice.delta.content;
        }
        if (!content && choice?.message?.text) {
            content = choice.message.text;
        }
        
        var finishReason = choice?.finish_reason;
        var refusal = choice?.message?.refusal;
        
        // Debug logging
        console.log('LLM Response:', {
            finish_reason: finishReason,
            content_length: content ? content.length : 0,
            content_preview: content ? content.substring(0, 100) : 'null',
            usage: payload?.usage,
            refusal: refusal,
            choice_keys: choice ? Object.keys(choice) : [],
            message_keys: choice?.message ? Object.keys(choice.message) : []
        });
        
        // Check if content is empty or just whitespace
        if (!content || (typeof content === 'string' && content.trim().length === 0)) {
            var errorMsg = 'LLM response has empty content.';
            if (finishReason) {
                errorMsg += ' Finish reason: ' + finishReason;
                if (finishReason === 'length') {
                    errorMsg += ' (Token limit reached. The model may have generated content but it was truncated or filtered.)';
                    setStatus('LLM output was truncated by the provider. Try a shorter prompt or adjust the upstream account limits, then retry.', 'error');
                } else if (finishReason === 'stop') {
                    errorMsg += ' (Model stopped generating, but content is empty.)';
                } else if (finishReason === 'content_filter') {
                    errorMsg += ' (Content was filtered by safety systems.)';
                }
            }
            if (refusal) {
                errorMsg += ' Refusal reason: ' + (typeof refusal === 'string' ? refusal : JSON.stringify(refusal));
            }
            // Log the full payload for debugging
            console.error('Full LLM payload:', JSON.stringify(payload, null, 2));
            console.error('Choice object:', JSON.stringify(choice, null, 2));
            
            // If we have usage tokens but no content, this is likely an API issue
            if (payload?.usage?.completion_tokens > 0) {
                errorMsg += ' Note: API consumed ' + payload.usage.completion_tokens + ' completion tokens but returned no content. This may indicate an API configuration issue.';
            }
            
            throw new Error(errorMsg);
        }
        
        var parsed = extractJsonPayload(content);
        return normalizeFlowElements(parsed);
    }

    function extractJsonPayload(content) {
        if (content && typeof content === 'object' && !Array.isArray(content)) {
            if (Array.isArray(content.nodes) || Array.isArray(content.edges) || Array.isArray(content.elements)) {
                return content;
            }
            if (typeof content.text === 'string') {
                content = content.text;
            } else if (typeof content.content === 'string') {
                content = content.content;
            }
        } else if (Array.isArray(content)) {
            content = content
                .map(function (segment) {
                    if (!segment) return '';
                    if (typeof segment === 'string') return segment;
                    if (typeof segment === 'object') {
                        if (typeof segment.text === 'string') return segment.text;
                        if (typeof segment.content === 'string') return segment.content;
                    }
                    return '';
                })
                .filter(function (segment) { return segment && segment.trim().length; })
                .join('\n');
        }

        if (typeof content !== 'string') return content || {};
        var trimmed = content.trim();
        if (trimmed.startsWith('```')) {
            trimmed = trimmed.replace(/^```(?:json)?/i, '');
            if (trimmed.endsWith('```')) {
                trimmed = trimmed.slice(0, -3);
            }
        }
        trimmed = trimmed.trim();
        try {
            return JSON.parse(trimmed);
        } catch (error) {
            throw new Error('LLM response was not valid JSON.');
        }
    }

    function normalizeFlowElements(parsed) {
        if (!parsed) return [];

        if (Array.isArray(parsed)) {
            var cytoscapeElements = parsed.filter(function (element) {
                var data = element && element.data;
                return data && (data.id || (data.source && data.target));
            });
            if (cytoscapeElements.length) {
                return cytoscapeElements;
            }
        }

        var nodes = [];
        var edges = [];

        if (Array.isArray(parsed.nodes)) {
            nodes = parsed.nodes;
        } else if (parsed.data && Array.isArray(parsed.data.nodes)) {
            nodes = parsed.data.nodes;
        } else if (parsed.graph && Array.isArray(parsed.graph.nodes)) {
            nodes = parsed.graph.nodes;
        }

        if (Array.isArray(parsed.edges)) {
            edges = parsed.edges;
        } else if (parsed.data && Array.isArray(parsed.data.edges)) {
            edges = parsed.data.edges;
        } else if (parsed.graph && Array.isArray(parsed.graph.edges)) {
            edges = parsed.graph.edges;
        } else if (Array.isArray(parsed.links)) {
            edges = parsed.links;
        } else if (Array.isArray(parsed.connections)) {
            edges = parsed.connections;
        }

        if (!nodes.length && Array.isArray(parsed.elements)) {
            nodes = parsed.elements
                .map(function (element) { return element && element.data && element.data.id ? { id: element.data.id, label: element.data.label } : null; })
                .filter(function (element) { return element; });
            edges = parsed.elements
                .map(function (element) { return element && element.data && element.data.source && element.data.target ? { source: element.data.source, target: element.data.target } : null; })
                .filter(function (element) { return element; });
        }

        var cyNodes = nodes
            .filter(function (node) { return node && node.id && node.label; })
            .map(function (node) { return { data: { id: String(node.id), label: String(node.label) } }; });
        var cyEdges = edges
            .filter(function (edge) { return edge && edge.source && edge.target; })
            .map(function (edge) { return { data: { source: String(edge.source), target: String(edge.target) } }; });
        return cyNodes.concat(cyEdges);
    }


    function getResponsiveNodeMetrics() {
        var width = window.innerWidth || document.documentElement.clientWidth || 1200;
        if (width >= 1600) {
            return { fontSize: 22, textMaxWidth: 360, padding: 30, spacingFactor: 1.3 };
        }
        if (width >= 1366) {
            return { fontSize: 20, textMaxWidth: 320, padding: 26, spacingFactor: 1.25 };
        }
        if (width >= 1200) {
            return { fontSize: 18, textMaxWidth: 280, padding: 24, spacingFactor: 1.2 };
        }
        if (width >= 992) {
            return { fontSize: 17, textMaxWidth: 250, padding: 22, spacingFactor: 1.15 };
        }
        if (width >= 768) {
            return { fontSize: 16, textMaxWidth: 230, padding: 20, spacingFactor: 1.1 };
        }
        return { fontSize: 15, textMaxWidth: 200, padding: 18, spacingFactor: 1.05 };
    }

    function debounce(fn, wait) {
        var timeout;
        return function () {
            var context = this;
            var args = arguments;
            clearTimeout(timeout);
            timeout = setTimeout(function () {
                fn.apply(context, args);
            }, wait);
        };
    }

    function escapeHtml(text) {
        var span = document.createElement('span');
        span.textContent = text;
        return span.innerHTML;
    }
});
