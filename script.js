const speed = document.getElementById("speed");
const torque = document.getElementById("torque");
const cost = document.getElementById("cost");

const speedP = document.getElementById("speedPriority");
const torqueP = document.getElementById("torquePriority");
const costP = document.getElementById("costPriority");

const scoreOut = document.getElementById("score");
const evalOut = document.getElementById("evaluation");
const focusOut = document.getElementById("focus");
const statusOut = document.getElementById("priorityStatus");

const canvas = document.getElementById("barChart");
const ctx = canvas.getContext("2d");

const designList = document.getElementById("designList");
const saveStatus = document.getElementById("saveStatus");
const STORAGE_KEY = "tradeoffDesigns";
let savedDesigns = [];
let lastResult = null;
let lastInputs = null;

const constraintProp = document.getElementById("constraintProp");
const constraintOp = document.getElementById("constraintOp");
const constraintLimit = document.getElementById("constraintLimit");
const constraintStatus = document.getElementById("constraintStatus");
const constraintList = document.getElementById("constraintList");
const brokenLine = document.getElementById("brokenLine");
const brokenOut = document.getElementById("broken");
let constraints = [];

function updateValues() {
    document.getElementById("speedVal").textContent = speed.value;
    document.getElementById("torqueVal").textContent = torque.value;
    document.getElementById("costVal").textContent = cost.value;
}

function getWeights() {
    const s = Number(speedP.value);
    const t = Number(torqueP.value);
    const c = Number(costP.value);

    if (s < 0 || t < 0 || c < 0) {
        statusOut.textContent = "Priorities cannot be negative";
        statusOut.style.color = "red";
        return null;
    }

    const total = s + t + c;

    // float tolerance
    if (Math.abs(total - 100) > 0.01) {
        statusOut.textContent = `Priority total must equal 100 (Current: ${Number(total.toFixed(2))})`;
        statusOut.style.color = "red";
        return null;
    }

    statusOut.textContent = "Priority distribution valid";
    statusOut.style.color = "green";

    return {
        speed: s / total,
        torque: t / total,
        cost: c / total
    };
}

function calculate() {
    const weights = getWeights();
    if (!weights) {
        lastResult = null;
        lastInputs = null;
        brokenLine.hidden = true;
        drawChart(null);
        scoreOut.textContent = "—";
        evalOut.textContent = "Fix priority inputs to evaluate";
        focusOut.textContent = "—";
        return;
    }

    lastInputs = {
        speed: Number(speed.value),
        torque: Number(torque.value),
        cost: Number(cost.value),
        weights
    };
    const result = evaluateDesign(
        lastInputs.speed,
        lastInputs.torque,
        lastInputs.cost,
        weights,
        constraints
    );
    lastResult = result;

    drawChart([
        { label: "Speed", value: result.parts.speed, color: "#0077b6" },
        { label: "Torque", value: result.parts.torque, color: "#00b4d8" },
        { label: "Cost", value: result.parts.cost, color: "#adb5bd" },
        { label: "Penalty", value: result.parts.penalty, color: "#d62828" },
        { label: "Total", value: result.raw, color: "#1b263b" }
    ]);

    scoreOut.textContent = result.score.toFixed(1);
    evalOut.textContent = result.evaluation;
    focusOut.textContent = result.focus;
    brokenLine.hidden = result.broken.length === 0;
    brokenOut.textContent = result.broken.join(", ");
}

function resizeCanvas() {
    // sharp screens
    const ratio = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = width / 2;

    canvas.width = width * ratio;
    canvas.height = height * ratio;
    canvas.style.height = `${height}px`;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}

function drawChart(parts) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    ctx.clearRect(0, 0, w, h);
    ctx.textAlign = "center";
    ctx.font = "12px Arial";

    if (!parts) {
        ctx.fillStyle = "#555";
        ctx.fillText("Fix the priorities to see the chart", w / 2, h / 2);
        return;
    }

    const zero = h * 0.42;
    const unit = (h * 0.3) / 10;
    const barWidth = w / 10;

    // zero line
    ctx.strokeStyle = "#999";
    ctx.beginPath();
    ctx.moveTo(w * 0.05, zero);
    ctx.lineTo(w * 0.95, zero);
    ctx.stroke();

    parts.forEach((part, i) => {
        const center = w * (0.15 + i * 0.175);
        const height = part.value * unit;

        ctx.fillStyle = part.color;
        ctx.fillRect(center - barWidth / 2, zero - Math.max(height, 0), barWidth, Math.abs(height));

        ctx.fillStyle = "#000";
        const valueY = part.value >= 0 ? zero - height - 6 : zero - height + 14;
        ctx.fillText(part.value.toFixed(2), center, valueY);
        ctx.fillText(part.label, center, h - 6);
    });
}

document.getElementById("saveBtn").addEventListener("click", () => {
    // invalid priorities
    if (!lastResult) {
        statusOut.textContent = "Fix the priorities before saving a design";
        statusOut.style.color = "red";
        return;
    }

    const name =
        document.getElementById("designName").value.trim() || "Unnamed Design";

    // keep inputs
    savedDesigns.push({ name, ...lastInputs, ...lastResult });

    savedDesigns = rankDesigns(savedDesigns);

    renderSaved();
    storeSaved();
});

function storeSaved() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(savedData(savedDesigns)));
        saveStatus.textContent = "";
        return true;
    } catch {
        saveStatus.textContent = "This browser blocked saving, so designs will reset on reload";
        saveStatus.style.color = "red";
        return false;
    }
}

function showSaveStatus(text, color) {
    saveStatus.textContent = text;
    saveStatus.style.color = color;
}

function addDesigns(designs) {
    savedDesigns = rankDesigns(savedDesigns.concat(designs.map((d) => ({
        ...d,
        ...evaluateDesign(d.speed, d.torque, d.cost, d.weights, constraints)
    }))));
    renderSaved();
}

document.getElementById("exportBtn").addEventListener("click", () => {
    if (savedDesigns.length === 0) {
        showSaveStatus("No saved designs to export", "red");
        return;
    }
    const text = JSON.stringify(savedData(savedDesigns), null, 2);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    link.download = "tradeoff-designs.json";
    link.click();
    URL.revokeObjectURL(link.href);
    showSaveStatus(`Exported ${savedDesigns.length} design(s)`, "green");
});

const importFile = document.getElementById("importFile");
document.getElementById("importBtn").addEventListener("click", () => importFile.click());

importFile.addEventListener("change", async () => {
    const file = importFile.files[0];
    importFile.value = "";
    if (!file)
        return;

    // size limit
    if (file.size > 1000000) {
        showSaveStatus("That file is too big to be a designs file", "red");
        return;
    }

    const designs = parseSaved(await file.text());
    if (designs.length === 0) {
        showSaveStatus("No valid designs found in that file", "red");
        return;
    }

    addDesigns(designs);
    if (storeSaved())
        showSaveStatus(`Imported ${designs.length} design(s)`, "green");
});

function loadSaved() {
    let text = null;
    try {
        text = localStorage.getItem(STORAGE_KEY);
    } catch {
        return;
    }
    if (!text)
        return;
    addDesigns(parseSaved(text));
}

document.getElementById("clearBtn").addEventListener("click", () => {
    savedDesigns = [];
    renderSaved();
    if (storeSaved()) {
        saveStatus.textContent = "Saved designs cleared";
        saveStatus.style.color = "#555";
    }
});

function recheckSaved() {
    // same weights, new rules
    savedDesigns = rankDesigns(savedDesigns.map((d) => ({
        name: d.name,
        speed: d.speed,
        torque: d.torque,
        cost: d.cost,
        weights: d.weights,
        ...evaluateDesign(d.speed, d.torque, d.cost, d.weights, constraints)
    })));
    renderSaved();
}

function constraintsChanged() {
    renderConstraints();
    calculate();
    recheckSaved();
}

document.getElementById("addConstraintBtn").addEventListener("click", () => {
    const limit = Number(constraintLimit.value);

    if (constraintLimit.value.trim() === "" || !Number.isFinite(limit) || limit < 1 || limit > 10) {
        constraintStatus.textContent = "Limit must be a number from 1 to 10";
        constraintStatus.style.color = "red";
        return;
    }

    const constraint = { prop: constraintProp.value, operator: constraintOp.value, limit };
    if (constraints.some((c) => label(c) === label(constraint))) {
        constraintStatus.textContent = `${label(constraint)} is already added`;
        constraintStatus.style.color = "red";
        return;
    }

    constraints.push(constraint);
    constraintStatus.textContent = `Added: ${label(constraint)}`;
    constraintStatus.style.color = "green";
    constraintsChanged();
});

function renderConstraints() {
    constraintList.innerHTML = "";
    constraints.forEach((c, i) => {
        const row = document.createElement("div");
        row.className = "constraint-item";

        const text = document.createElement("span");
        text.textContent = label(c);

        const remove = document.createElement("button");
        remove.textContent = "Remove";
        remove.addEventListener("click", () => {
            constraints.splice(i, 1);
            constraintStatus.textContent = `Removed: ${label(c)}`;
            constraintStatus.style.color = "#555";
            constraintsChanged();
        });

        row.append(text, remove);
        constraintList.appendChild(row);
    });
}

function renderSaved() {
    designList.innerHTML = "";
    savedDesigns.forEach((d, i) => {
        const div = document.createElement("div");
        div.className = "design-card";

        // plain text
        const title = document.createElement("strong");
        title.textContent = `${i + 1}. ${d.name}`;

        let note = "";
        if (d.torque < MIN_TORQUE)
            note += " (fails torque rule)";
        if (d.broken.length > 0)
            note += ` (breaks ${d.broken.join(", ")})`;
        div.append(
            title,
            document.createElement("br"),
            `Score: ${d.score.toFixed(1)} / 100${note}`
        );
        designList.appendChild(div);
    });
}

[speed, torque, cost, speedP, torqueP, costP].forEach(el =>
    el.addEventListener("input", () => {
        updateValues();
        calculate();
    })
);

window.addEventListener("resize", () => {
    resizeCanvas();
    calculate();
});

resizeCanvas();
updateValues();
calculate();
loadSaved();
