import cytoscape from "cytoscape";

export class FlowCard {
    constructor({ prompt, template, gallery, emptyState, metrics, orientation }) {
        if (!template || !gallery) throw new Error("Missing flow template or gallery");

        this.prompt = prompt;
        this.metrics = metrics;
        this.orientation = orientation;
        this.template = template;
        this.gallery = gallery;
        this.emptyState = emptyState;

        this.node = this.template.content.firstElementChild.cloneNode(true);
        this.gallery.appendChild(this.node);
        this.toggleEmptyState();

        this.titleEl = this.node.querySelector(".flow-card-title");
        this.metaEl = this.node.querySelector(".flow-card-meta");
        this.container = this.node.querySelector(".cy-container");
        this.loadingEl = this.node.querySelector(".cy-loading");

        if (this.titleEl) this.titleEl.textContent = `Flow for "${prompt}"`;
        if (this.metaEl) this.metaEl.textContent = new Date().toLocaleTimeString();

        this.layoutOptions = FlowCard.createLayoutOptions(this.orientation, this.metrics.spacingFactor);
        this.cy = FlowCard.createCyInstance(this.container, this.metrics);
    }

    static createLayoutOptions(orientation, spacingFactor) {
        return {
            name: "breadthfirst",
            directed: true,
            padding: 30,
            spacingFactor,
            avoidOverlap: true,
            nodeDimensionsIncludeLabels: true,
            animate: true,
            animationDuration: 650,
            transform: (_node, position) => (orientation === "horizontal" ? { x: position.y, y: position.x } : position),
        };
    }

    static createCyInstance(container, metrics) {
        return cytoscape({
            container,
            style: [
                {
                    selector: "node",
                    style: {
                        "background-color": "#4A90E2",
                        "background-gradient-stop-colors": "#4A90E2 #357ABD",
                        "background-gradient-direction": "to-bottom-right",
                        "border-width": 3,
                        "border-color": "#2C5F8D",
                        "border-style": "solid",
                        shape: "round-rectangle",
                        label: "data(label)",
                        "text-valign": "center",
                        "text-halign": "center",
                        color: "#ffffff",
                        "text-outline-width": 1,
                        "text-outline-color": "#1a1a1a",
                        "text-outline-opacity": 0.3,
                        width: (ele) => FlowCard.computeWidth(ele, metrics),
                        height: (ele) => FlowCard.computeHeight(ele, metrics),
                        padding: `${metrics.padding}px`,
                        "font-family": "Segoe UI, -apple-system, BlinkMacSystemFont, sans-serif",
                        "font-size": `${metrics.fontSize}px`,
                        "font-weight": "600",
                        "text-wrap": "wrap",
                        "text-max-width": `${metrics.textMaxWidth}px`,
                        "text-margin-y": 0,
                        "overlay-opacity": 0,
                    },
                },
                {
                    selector: "edge",
                    style: {
                        width: 3,
                        "line-color": "#4A90E2",
                        "target-arrow-color": "#2C5F8D",
                        "target-arrow-shape": "triangle",
                        "target-arrow-fill": "filled",
                        "arrow-scale": 1.5,
                        "curve-style": "bezier",
                        opacity: 1,
                        "line-style": "solid",
                        "source-endpoint": "outside-to-node",
                        "target-endpoint": "outside-to-node",
                        "target-distance-from-node": 5,
                    },
                },
            ],
            userZoomingEnabled: true,
            userPanningEnabled: true,
        });
    }

    static computeWidth(ele, metrics) {
        const label = ele.data("label") || "";
        const padding = metrics.padding * 2;
        const perChar = metrics.fontSize * 0.75;
        const estimated = label.length * perChar + padding;
        const maxContentWidth = metrics.textMaxWidth + padding;
        return Math.max(160, Math.min(estimated, maxContentWidth));
    }

    static computeHeight(ele, metrics) {
        const label = ele.data("label") || "";
        const charsPerLine = Math.max(1, Math.floor(metrics.textMaxWidth / (metrics.fontSize * 0.6)));
        const estimatedLines = Math.ceil(label.length / charsPerLine) || 1;
        return Math.max(70, estimatedLines * (metrics.fontSize * 1.8) + metrics.padding);
    }

    toggleEmptyState() {
        if (!this.emptyState) return;
        const hasCards = this.gallery.querySelectorAll(".flow-card").length > 0;
        this.emptyState.classList.toggle("d-none", hasCards);
    }

    setLoading(isLoading) {
        if (this.loadingEl) this.loadingEl.style.display = isLoading ? "flex" : "none";
    }

    setMeta(label) {
        if (!this.metaEl) return;
        this.metaEl.textContent = `${label} • ${new Date().toLocaleTimeString()}`;
    }

    scrollIntoView() {
        this.node?.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    updateMetrics(metrics, orientation) {
        this.metrics = metrics;
        this.orientation = orientation;
        this.layoutOptions = FlowCard.createLayoutOptions(this.orientation, this.metrics.spacingFactor);
        this.cy
            .style()
            .selector("node")
            .style({
                "font-size": `${metrics.fontSize}px`,
                "text-max-width": `${metrics.textMaxWidth}px`,
                padding: `${metrics.padding}px`,
            })
            .update();
        this.cy.layout(this.layoutOptions).run();
        this.fit();
    }

    async renderElements(elements) {
        this.cy.elements().remove();
        await FlowCard.animateElements(this.cy, elements, this.layoutOptions);
        this.fit();
    }

    fit() {
        this.cy.fit(this.cy.elements(), 80);
        if (this.cy.zoom() < 0.4) this.cy.zoom(0.4);
        this.cy.center(this.cy.elements());
    }

    static animateElements(cy, elements, layoutOptions) {
        return new Promise((resolve) => {
            let index = 0;
            const delay = 650;

            function addNext() {
                if (index >= elements.length) {
                    resolve();
                    return;
                }
                cy.add(elements[index]);
                cy.layout(layoutOptions).run();
                index += 1;
                setTimeout(addNext, delay);
            }

            if (!elements.length) {
                resolve();
                return;
            }

            addNext();
        });
    }
}

export class FlowGallery {
    constructor({ template, galleryEl, emptyStateEl }) {
        this.template = template;
        this.galleryEl = galleryEl;
        this.emptyStateEl = emptyStateEl;
        this.cards = [];
    }

    createCard(prompt, metrics, orientation) {
        const card = new FlowCard({
            prompt,
            template: this.template,
            gallery: this.galleryEl,
            emptyState: this.emptyStateEl,
            metrics,
            orientation,
        });
        this.cards.push(card);
        return card;
    }

    forEach(callback) {
        this.cards.forEach(callback);
    }
}

export function getResponsiveNodeMetrics() {
    const width = window.innerWidth || document.documentElement.clientWidth || 1200;
    if (width >= 1600) return { fontSize: 22, textMaxWidth: 360, padding: 30, spacingFactor: 1.3 };
    if (width >= 1366) return { fontSize: 20, textMaxWidth: 320, padding: 26, spacingFactor: 1.25 };
    if (width >= 1200) return { fontSize: 18, textMaxWidth: 280, padding: 24, spacingFactor: 1.2 };
    if (width >= 992) return { fontSize: 17, textMaxWidth: 250, padding: 22, spacingFactor: 1.15 };
    if (width >= 768) return { fontSize: 16, textMaxWidth: 230, padding: 20, spacingFactor: 1.1 };
    return { fontSize: 15, textMaxWidth: 200, padding: 18, spacingFactor: 1.05 };
}
