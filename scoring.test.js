const test = require("node:test");
const assert = require("node:assert");

const { scoreRange, findFocus, meets, label, evaluateDesign, rankDesigns, parseSaved, savedData } = require("./scoring.js");

// same as python
const EQUAL = { speed: 1 / 3, torque: 1 / 3, cost: 1 / 3 };
const WEIGHTS = { speed: 0.4, torque: 0.4, cost: 0.2 };

// close enough
function near(actual, expected) {
    assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);
}

test("range is always 10", () => {
    for (const weights of [EQUAL, WEIGHTS, { speed: 1, torque: 0, cost: 0 }]) {
        const { best, worst } = scoreRange(weights);
        near(best - worst, 10);
    }
});

test("best and worst designs", () => {
    near(evaluateDesign(10, 10, 1, WEIGHTS).score, 100);
    near(evaluateDesign(1, 1, 10, WEIGHTS).score, 0);
});

test("example designs", () => {
    const a = evaluateDesign(8, 6, 3, WEIGHTS);
    const b = evaluateDesign(5, 9, 7, WEIGHTS);
    near(a.score, 72);
    near(b.score, 64);
    assert.strictEqual(a.evaluation, "Acceptable trade-off, but with limitations.");
});

test("low torque", () => {
    // penalty case
    const weak = evaluateDesign(8, 4, 3, WEIGHTS);
    const strong = evaluateDesign(8, 5, 3, WEIGHTS);
    assert.strictEqual(weak.evaluation, "Fails minimum torque constraint.");
    near(strong.score - weak.score, 14);
});

test("cutoffs", () => {
    assert.strictEqual(evaluateDesign(10, 9, 2, WEIGHTS).evaluation, "Well-balanced trade-off.");
    assert.strictEqual(evaluateDesign(5, 5, 9, WEIGHTS).evaluation, "Not optimal trade-off.");
});

test("focus", () => {
    assert.strictEqual(findFocus(10, 9, 5, EQUAL), "Performance-focused (speed-driven)");
    assert.strictEqual(findFocus(5, 9, 6, EQUAL), "Power-focused (torque-driven)");
    assert.strictEqual(findFocus(6, 6, 2, EQUAL), "Cost-efficient");
    assert.strictEqual(findFocus(5, 5, 6, EQUAL), "Balanced properties");
    // old rule bug
    assert.strictEqual(findFocus(10, 10, 8, EQUAL), "Balanced properties");
    const torqueHeavy = { speed: 0.2, torque: 0.6, cost: 0.2 };
    assert.strictEqual(findFocus(8, 6, 5, torqueHeavy), "Power-focused (torque-driven)");
    // weights passed through
    assert.strictEqual(evaluateDesign(8, 6, 5, torqueHeavy).focus, "Power-focused (torque-driven)");
});

test("failing ranks last", () => {
    // higher score
    const fails = { name: "fails", ...evaluateDesign(10, 4, 1, WEIGHTS) };
    const passes = { name: "B", ...evaluateDesign(5, 9, 7, WEIGHTS) };
    near(fails.score, 66);
    assert.deepStrictEqual(rankDesigns([fails, passes]).map((d) => d.name), ["B", "fails"]);
});

test("meets and label", () => {
    assert.ok(meets(6, "<=", 6));
    assert.ok(!meets(7, "<=", 6));
    assert.ok(meets(5, ">=", 5));
    assert.ok(!meets(4, ">=", 4.5));
    assert.strictEqual(label({ prop: "cost", operator: "<=", limit: 6 }), "cost <= 6");
    assert.strictEqual(label({ prop: "speed", operator: ">=", limit: 6.5 }), "speed >= 6.5");
});

test("constraints", () => {
    const rules = [
        { prop: "cost", operator: "<=", limit: 6 },
        { prop: "speed", operator: ">=", limit: 6 }
    ];
    const broke = evaluateDesign(5, 9, 7, WEIGHTS, rules);
    // score unchanged
    near(broke.score, 64);
    assert.strictEqual(broke.passes, false);
    assert.deepStrictEqual(broke.broken, ["cost <= 6", "speed >= 6"]);
    assert.strictEqual(broke.evaluation, "Fails your constraints.");

    const ok = evaluateDesign(8, 6, 3, WEIGHTS, rules);
    assert.strictEqual(ok.passes, true);
    assert.deepStrictEqual(ok.broken, []);

    // torque message first
    const both = evaluateDesign(8, 4, 9, WEIGHTS, rules);
    assert.strictEqual(both.evaluation, "Fails minimum torque constraint.");
    assert.deepStrictEqual(both.broken, ["cost <= 6"]);

    // none by default
    assert.deepStrictEqual(evaluateDesign(5, 9, 7, WEIGHTS).broken, []);
});

test("broken rule ranks last", () => {
    const rules = [{ prop: "cost", operator: "<=", limit: 6 }];
    const pricey = { name: "pricey", ...evaluateDesign(10, 10, 7, WEIGHTS, rules) };
    const cheap = { name: "cheap", ...evaluateDesign(5, 6, 5, WEIGHTS, rules) };
    assert.ok(pricey.score > cheap.score);
    assert.deepStrictEqual(rankDesigns([pricey, cheap]).map((d) => d.name), ["cheap", "pricey"]);
});

test("rejects bad inputs", () => {
    const rule = { prop: "cost", operator: "<=", limit: 6 };
    // edges are fine
    assert.doesNotThrow(() => evaluateDesign(1, 10, 1, WEIGHTS, [rule]));
    for (const bad of [0, 11, NaN, Infinity, "5", undefined]) {
        assert.throws(() => evaluateDesign(bad, 5, 5, WEIGHTS), RangeError);
        assert.throws(() => evaluateDesign(5, 5, bad, WEIGHTS), RangeError);
    }
    const badWeights = [
        undefined,
        { speed: 0.5, torque: 0.3, cost: 0.1 },
        { speed: 1.2, torque: -0.2, cost: 0 },
        { speed: "0.5", torque: 0.3, cost: 0.2 }
    ];
    for (const w of badWeights)
        assert.throws(() => evaluateDesign(5, 5, 5, w), RangeError);
    const badRules = [
        [{ prop: "price", operator: "<=", limit: 6 }],
        [{ prop: "cost", operator: "<", limit: 6 }],
        [{ prop: "cost", operator: "<=", limit: 11 }],
        [null],
        rule
    ];
    for (const r of badRules)
        assert.throws(() => evaluateDesign(5, 5, 5, WEIGHTS, r), RangeError);
});

test("parseSaved", () => {
    const w = { speed: 0.5, torque: 0.3, cost: 0.2 };
    const good = { name: "A", speed: 8, torque: 6, cost: 3, weights: w };
    const text = JSON.stringify([
        good,
        { name: "low", speed: 0, torque: 6, cost: 3, weights: w },
        { name: "bad weights", speed: 8, torque: 6, cost: 3, weights: { speed: 1, torque: 1, cost: 1 } },
        { speed: 8, torque: 6, cost: 3, weights: w },
        null
    ]);
    assert.deepStrictEqual(parseSaved(text), [good]);

    // broken data
    assert.deepStrictEqual(parseSaved("not json"), []);
    assert.deepStrictEqual(parseSaved("{}"), []);
    assert.deepStrictEqual(parseSaved("null"), []);
});

test("export round trip", () => {
    const w = { speed: 0.5, torque: 0.3, cost: 0.2 };
    const designs = [
        { name: "A", speed: 8, torque: 6, cost: 3, weights: w, ...evaluateDesign(8, 6, 3, w) },
        { name: "B", speed: 5, torque: 9, cost: 7, weights: w, ...evaluateDesign(5, 9, 7, w) }
    ];
    const data = savedData(designs);
    // no scores
    assert.ok(!("score" in data[0]));
    assert.deepStrictEqual(parseSaved(JSON.stringify(data, null, 2)), data);
});
