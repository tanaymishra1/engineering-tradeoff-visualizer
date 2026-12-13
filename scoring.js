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

function evaluateDesign(speed, torque, cost, weights, constraints = []) {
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

// node tests
if (typeof module !== "undefined") {
    module.exports = { scoreRange, findFocus, meets, label, evaluateDesign, rankDesigns };
}
