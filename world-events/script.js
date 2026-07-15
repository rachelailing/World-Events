// --------------------------------------------------
// 1. Load and clean data from CSV
// --------------------------------------------------

let allData = [];

d3.csv("World Important Dates.csv").then(function(rawData) {
    const cleaned = rawData.filter(function(d) {
        d.parsedYear = parseHistoricalYear(d["Year"]);
        return d.parsedYear !== null;
    });

    cleaned.forEach(function(d) {
        d["Name of Incident"] = d["Name of Incident"].replace(/Unknown/g, "").trim();
        d.displayYear = formatHistoricalYear(d.parsedYear);
    });

    cleaned.sort((a, b) => a.parsedYear - b.parsedYear);

    console.log(`Total rows: ${rawData.length}`);
    console.log(`After cleaning: ${cleaned.length}`);

    allData = cleaned;

    const countries = [...new Set(cleaned.map(d => d["Country"]))].sort();
    const eventTypes = [...new Set(cleaned.map(d => d["Type of Event"]))].sort();

    populateDropdown("filter-country", countries);
    populateDropdown("filter-type", eventTypes);

    document.getElementById("search-input").addEventListener("input", applyFilters);
    document.getElementById("filter-country").addEventListener("change", applyFilters);
    document.getElementById("filter-type").addEventListener("change", applyFilters);
    document.getElementById("btn-year-apply").addEventListener("click", applyFilters);

    document.getElementById("btn-reset").addEventListener("click", function() {
        document.getElementById("search-input").value = "";
        document.getElementById("filter-country").value = "All";
        document.getElementById("filter-type").value = "All";
        document.getElementById("year-min").value = "";
        document.getElementById("year-max").value = "";
        drawTimeline(allData);
    });

    drawTimeline(allData);
});

// --------------------------------------------------
// Helper: Populate a select dropdown
// --------------------------------------------------
function populateDropdown(id, values) {
    const select = document.getElementById(id);
    values.forEach(function(val) {
        const option = document.createElement("option");
        option.value = val;
        option.textContent = val;
        select.appendChild(option);
    });
}

// --------------------------------------------------
// Task 4 & 5: Apply search + filters and redraw
// --------------------------------------------------
function applyFilters() {
    const searchText = document.getElementById("search-input").value.toLowerCase();
    const countryFilter = document.getElementById("filter-country").value;
    const typeFilter = document.getElementById("filter-type").value;
    const yearMin = parseInt(document.getElementById("year-min").value) || null;
    const yearMax = parseInt(document.getElementById("year-max").value) || null;

    const filtered = allData.filter(function(d) {
        const matchesSearch = d["Name of Incident"].toLowerCase().includes(searchText);
        const matchesCountry = countryFilter === "All" || d["Country"] === countryFilter;
        const matchesType = typeFilter === "All" || d["Type of Event"] === typeFilter;
        const matchesYearMin = yearMin === null || d.parsedYear >= yearMin;
        const matchesYearMax = yearMax === null || d.parsedYear <= yearMax;

        return matchesSearch && matchesCountry && matchesType && matchesYearMin && matchesYearMax;
    });

    drawTimeline(filtered);
}

// --------------------------------------------------
// Helper: Convert CSV year values into historical year numbers
// --------------------------------------------------
function parseHistoricalYear(value) {
    if (!value) return null;

    const yearText = String(value).trim();
    if (yearText === "" || yearText.toLowerCase() === "unknown") return null;

    const match = yearText.match(/(\d+)/);
    if (!match) return null;

    const year = Number(match[1]);
    if (!Number.isFinite(year)) return null;

    return /B\.?C\.?E?|BCE/i.test(yearText) ? -year : year;
}

// --------------------------------------------------
// Helper: Format axis and tooltip years
// --------------------------------------------------
function formatHistoricalYear(year) {
    if (year < 0) return `${Math.abs(year)} BCE`;
    if (year === 0) return "0 CE";
    return `${year} CE`;
}

// --------------------------------------------------
// 2. Draw the interactive historical timeline
// --------------------------------------------------
function drawTimeline(data) {
    d3.select("#timeline").selectAll("svg").remove();
    d3.select("#timeline").select(".no-results").remove();
    updateSummaryDashboard(data);

    if (data.length === 0) {
        d3.select("#timeline")
            .append("p")
            .attr("class", "no-results")
            .text("No events match your search or filter.");
        return;
    }

    const width = 1100;
    const height = 430;
    const margin = { top: 28, right: 55, bottom: 82, left: 55 };
    const plotTop = margin.top;
    const plotBottom = height - margin.bottom;
    const plotHeight = plotBottom - plotTop;

    const svg = d3
        .select("#timeline")
        .append("svg")
        .attr("viewBox", `0 0 ${width} ${height}`)
        .attr("width", "100%")
        .attr("height", height);

    const rawDomain = d3.extent(data, d => d.parsedYear);
    const domain = [
        Math.floor(rawDomain[0] / 500) * 500,
        Math.ceil(rawDomain[1] / 500) * 500
    ];

    const xScale = d3
        .scaleLinear()
        .domain(domain)
        .range([margin.left, width - margin.right]);

    const tickStart = Math.ceil(domain[0] / 500) * 500;
    const tickEnd = Math.floor(domain[1] / 500) * 500;
    const tickValues = d3.range(tickStart, tickEnd + 1, 500);

    const gridGroup = svg.append("g")
        .attr("class", "grid-lines")
        .selectAll("line")
        .data(tickValues)
        .enter()
        .append("line")
        .attr("x1", d => xScale(d))
        .attr("x2", d => xScale(d))
        .attr("y1", plotTop)
        .attr("y2", plotBottom);

    const axisGroup = svg.append("g")
        .attr("class", "axis")
        .attr("transform", `translate(0, ${plotBottom})`)
        .call(
            d3.axisBottom(xScale)
                .tickValues(tickValues)
                .tickFormat(formatHistoricalYear)
                .tickSizeOuter(0)
        );

    svg.append("text")
        .attr("class", "axis-title")
        .attr("x", width / 2)
        .attr("y", height - 28)
        .text("Historical year");

    const colorScale = d3
        .scaleOrdinal()
        .domain(["Positive", "Negative", "Mixed", "Ongoing"])
        .range(["#16823a", "#ef2b2d", "#f08a1f", "#2563eb"]);

    const tooltip = d3.select("#tooltip");

    const nodes = data.map(function(d, i) {
        return {
            data: d,
            x: xScale(d.parsedYear),
            y: plotTop + ((i * 37) % plotHeight)
        };
    });

    const simulation = d3.forceSimulation(nodes)
        .force("x", d3.forceX(d => xScale(d.data.parsedYear)).strength(1))
        .force("y", d3.forceY(plotTop + plotHeight / 2).strength(0.045))
        .force("collide", d3.forceCollide(5))
        .stop();

    for (let i = 0; i < 180; i++) simulation.tick();

    nodes.forEach(function(node) {
        node.x = Math.max(margin.left, Math.min(width - margin.right, node.x));
        node.y = Math.max(plotTop + 6, Math.min(plotBottom - 6, node.y));
    });

    const points = svg.selectAll(".event-circle")
        .data(nodes)
        .enter()
        .append("circle")
        .attr("class", "event-circle")
        .attr("cx", d => d.x)
        .attr("cy", d => d.y)
        .attr("r", 0)
        .attr("fill", d => colorScale(d.data["Outcome"]) || "#64748b")
        .on("mouseover", function(event, node) {
            const d = node.data;

            d3.select(this)
                .transition().duration(150)
                .attr("r", 7);

            tooltip
                .style("display", "block")
                .html(`
                    <strong>${d["Name of Incident"]}</strong><br>
                    Year: ${d.displayYear}<br>
                    Country: ${d["Country"]}<br>
                    Type: ${d["Type of Event"]}<br>
                    Outcome: ${d["Outcome"]}
                `);
        })
        .on("mousemove", function(event) {
            tooltip
                .style("left", `${event.pageX + 15}px`)
                .style("top", `${event.pageY + 15}px`);
        })
        .on("mouseout", function() {
            d3.select(this)
                .transition().duration(150)
                .attr("r", 4);

            tooltip.style("display", "none");
        })
        .transition().duration(600)
        .attr("r", 4);

    const zoom = d3.zoom()
        .scaleExtent([1, 18])
        .translateExtent([[margin.left, 0], [width - margin.right, height]])
        .extent([[margin.left, 0], [width - margin.right, height]])
        .on("zoom", function(event) {
            const zoomedScale = event.transform.rescaleX(xScale);

            axisGroup.call(
                d3.axisBottom(zoomedScale)
                    .tickValues(tickValues)
                    .tickFormat(formatHistoricalYear)
                    .tickSizeOuter(0)
            );

            gridGroup
                .attr("x1", d => zoomedScale(d))
                .attr("x2", d => zoomedScale(d));

            points.attr("cx", d => zoomedScale(d.data.parsedYear));
        });

    svg.call(zoom);

    drawLegend(data, colorScale);
}

// --------------------------------------------------
// Task 7: Update summary dashboard
// --------------------------------------------------
function updateSummaryDashboard(data) {
    const totalEvents = data.length;
    const years = data.map(d => d.parsedYear);
    const countryCount = new Set(data.map(d => d["Country"]).filter(Boolean)).size;
    const typeCount = new Set(data.map(d => d["Type of Event"]).filter(Boolean)).size;

    document.getElementById("stat-total-events").textContent = totalEvents;
    document.getElementById("stat-earliest-year").textContent =
        totalEvents > 0 ? formatHistoricalYear(d3.min(years)) : "-";
    document.getElementById("stat-latest-year").textContent =
        totalEvents > 0 ? formatHistoricalYear(d3.max(years)) : "-";
    document.getElementById("stat-country-count").textContent = countryCount;
    document.getElementById("stat-type-count").textContent = typeCount;
}

// --------------------------------------------------
// Task 6: Draw color legend
// --------------------------------------------------
function drawLegend(data, colorScale) {
    d3.select("#legend").html("");

    const types = ["Positive", "Negative", "Mixed", "Ongoing"];
    const legend = d3.select("#legend");

    legend.append("p")
        .attr("class", "legend-title")
        .text("Color Legend - Outcome");

    const items = legend
        .append("div")
        .attr("class", "legend-items");

    types.forEach(function(type) {
        const item = items
            .append("div")
            .attr("class", "legend-item");

        item.append("span")
            .attr("class", "legend-dot")
            .style("background-color", colorScale(type));

        item.append("span")
            .attr("class", "legend-label")
            .text(type);
    });
}
