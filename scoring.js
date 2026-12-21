// rating limits
const LOW = 1;
const HIGH = 10;

// torque rule
const MIN_TORQUE = 5;
const TORQUE_PENALTY = 1;

// score cutoffs
const WELL_BALANCED = 75;
const ACCEPTABLE = 50;

function scoreRange(weights) {
    const best =
        HIGH * weights.speed +
        HIGH * weights.torque -
        LOW * weights.cost;

    // includes penalty
    const worst =
        LOW * weights.speed +
        LOW * weights.torque -
        HIGH * weights.cost -
        TORQUE_PENALTY;

    return { best, worst };
}

// close enough to tie
const TIE_SHARE = 0.05;

const FOCUS_LABELS = {
    speed: "Performance-focused (speed-driven)",
    torque: "Power-focused (torque-driven)",
    cost: "Cost-efficient"
};

function findFocus(speed, torque, cost, weights) {
    // what each adds
    const parts = {
        speed: speed * weights.speed,
        torque: torque * weights.torque,
        // cheapness, 1-10
        cost: (LOW + HIGH - cost) * weights.cost
    };
    const ranked = Object.keys(parts).sort((a, b) => parts[b] - parts[a]);
    const top = parts[ranked[0]];
    const second = parts[ranked[1]];
    if (top - second <= TIE_SHARE * top)
        return "Balanced properties";
    return FOCUS_LABELS[ranked[0]];
}

// user rules
function meets(value, operator, limit) {
    if (operator === ">=")
        return value >= limit;
    return value <= limit;
}

function label(constraint) {
    return `${constraint.prop} ${constraint.operator} ${constraint.limit}`;
}

// input checks
function inputProblem(speed, torque, cost, weights, constraints) {
    const inRange = (x) => Number.isFinite(x) && x >= 1 && x <= 10;
    if (![speed, torque, cost].every(inRange))
        return "speed, torque and cost must be numbers from 1 to 10";
    if (!weights || typeof weights !== "object")
        return "weights are missing";
    const w = [weights.speed, weights.torque, weights.cost];
    if (!w.every((x) => Number.isFinite(x) && x >= 0))
        return "weights must be numbers of 0 or more";
    if (Math.abs(w[0] + w[1] + w[2] - 1) >= 0.001)
        return "weights must add up to 1";
    if (!Array.isArray(constraints))
        return "constraints must be a list";
    const ok = (c) => c && ["speed", "torque", "cost"].includes(c.prop) &&
        [">=", "<="].includes(c.operator) && inRange(c.limit);
    if (!constraints.every(ok))
        return "each constraint needs speed, torque or cost, >= or <=, and a limit from 1 to 10";
    return null;
}

function evaluateDesign(speed, torque, cost, weights, constraints = []) {
    const problem = inputProblem(speed, torque, cost, weights, constraints);
    if (problem)
        throw new RangeError(problem);

    const parts = {
        speed: speed * weights.speed,
        torque: torque * weights.torque,
        cost: -cost * weights.cost,
        // torque penalty
        penalty: torque < MIN_TORQUE ? -TORQUE_PENALTY : 0
    };
    const raw = parts.speed + parts.torque + parts.cost + parts.penalty;

    // scale 0-100
    const range = scoreRange(weights);
    const score = (raw - range.worst) / (range.best - range.worst) * 100;

    const values = { speed, torque, cost };
    const broken = constraints
        .filter((c) => !meets(values[c.prop], c.operator, c.limit))
        .map(label);
    const passes = torque >= MIN_TORQUE && broken.length === 0;

    let evaluation;
    if (torque < MIN_TORQUE)
        evaluation = "Fails minimum torque constraint.";
    else if (broken.length > 0)
        evaluation = "Fails your constraints.";
    else if (score >= WELL_BALANCED)
        evaluation = "Well-balanced trade-off.";
    else if (score >= ACCEPTABLE)
        evaluation = "Acceptable trade-off, but with limitations.";
    else
        evaluation = "Not optimal trade-off.";

    return { parts, raw, score, passes, broken, evaluation, focus: findFocus(speed, torque, cost, weights) };
}

function rankDesigns(designs) {
    // passing first
    return [...designs].sort((a, b) => (b.passes - a.passes) || (b.score - a.score));
}

// stored designs
function parseSaved(text) {
    let data;
    try {
        data = JSON.parse(text);
    } catch {
        return [];
    }
    if (!Array.isArray(data))
        return [];

    return data.filter((d) => d && typeof d.name === "string" &&
        inputProblem(d.speed, d.torque, d.cost, d.weights, []) === null
    ).map((d) => ({
        name: d.name,
        speed: d.speed,
        torque: d.torque,
        cost: d.cost,
        weights: { speed: d.weights.speed, torque: d.weights.torque, cost: d.weights.cost }
    }));
}

function savedData(designs) {
    // inputs only
    return designs.map((d) => ({
        name: d.name,
        speed: d.speed,
        torque: d.torque,
        cost: d.cost,
        weights: { speed: d.weights.speed, torque: d.weights.torque, cost: d.weights.cost }
    }));
}

// node tests
if (typeof module !== "undefined") {
    module.exports = { scoreRange, findFocus, meets, label, evaluateDesign, rankDesigns, parseSaved, savedData };
}
