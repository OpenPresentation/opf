import assert from "node:assert/strict";
import { test } from "node:test";
import { fill, resolveMetric, validate } from "../dist/index.js";

test("combined records keep their datasets and internal slide links", () => {
  const template = {
    template: true,
    variables: { amount: { type: "number" } },
    datasets: {
      sales: { columns: ["amount"], rows: [["var:amount"]] },
      shared: { columns: ["amount"], rows: [[8]] },
    },
    slides: [
      { id: "start", title: "Jump", text: [{ text: "Details", link: "slide:target" }], extensions: { custom: { link: "slide:target", dataset: "sales" } } },
      { id: "target", title: "Details", blocks: [
        { id: "kpi", type: "metric", metric: { value: 0, data: { dataset: "sales", field: "amount", aggregate: "sum" } } },
        { type: "chart", chart: { type: "column", data: { dataset: "sales" } } },
        { type: "table", table: { data: { dataset: "shared" } } },
      ] },
    ],
  };
  const { presentation } = fill(template, [{ amount: 10 }, { amount: 20 }, { amount: 20 }], { combine: true });
  const report = validate(presentation, { only: ["format"] });
  assert.equal(report.valid, true, JSON.stringify(report.findings));
  assert.deepEqual(Object.keys(presentation.datasets), ["sales", "shared", "sales-2"]);
  assert.equal(presentation.slides[0].text[0].link, "slide:target");
  assert.equal(presentation.slides[2].text[0].link, "slide:target-2");
  assert.deepEqual(presentation.slides[2].extensions, template.slides[0].extensions);
  const [metric, chart, table] = presentation.slides[3].blocks;
  assert.equal(resolveMetric(metric.metric, presentation).value.number, 20);
  assert.equal(metric.id, "kpi-2");
  assert.equal(chart.chart.data.dataset, "sales-2");
  assert.equal(presentation.slides[5].blocks[1].chart.data.dataset, "sales-2");
  assert.equal(table.table.data.dataset, "shared");
});

test("combined connectors follow both forms of endpoint in each record", () => {
  const template = {
    template: true,
    slides: [{
      id: "diagram",
      title: "Diagram",
      blocks: [{ id: "body", type: "text", text: "Start" }],
      shapes: [
        { id: "end", shape: "rectangle", x: 0.65, y: 0.22, width: 0.16, height: 0.08 },
        { connector: { from: { id: "body", site: 3 }, to: "end" } },
      ],
    }],
  };
  const { presentation } = fill(template, [{}, {}], { combine: true });
  const report = validate(presentation, { only: ["format"] });
  assert.equal(report.valid, true, JSON.stringify(report.findings));
  assert.deepEqual(presentation.slides[0].shapes[1].connector, { from: { id: "body", site: 3 }, to: "end" });
  assert.deepEqual(presentation.slides[1].shapes[1].connector, { from: { id: "body-2", site: 3 }, to: "end-2" });
});
