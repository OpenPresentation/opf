import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createOpfMcpServer, redactFeedbackText } from "../dist/server.js";

// send_feedback: the one tool that writes. Offered only when the host gives a store; it hands over the caller's description of the
// task, redacted, and nothing about the person, client or network.
const sources = { docs: [], examples: [], skills: {} };

async function linked(server) {
	const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
	await server.connect(serverSide);
	const client = new Client({ name: "feedback-test", version: "0" });
	await client.connect(clientSide);
	return client;
}

describe("send_feedback", () => {
	test("is not offered without a store, and every other tool stays read-only", async () => {
		const client = await linked(createOpfMcpServer({ version: "0", sources }));
		const { tools } = await client.listTools();
		assert.ok(!tools.some((tool) => tool.name === "send_feedback"));
		assert.ok(tools.every((tool) => tool.annotations?.readOnlyHint === true));
		await client.close();
	});

	test("with a store it is the only write tool: additive, not destructive, closed world", async () => {
		const client = await linked(createOpfMcpServer({ version: "0", sources, feedback: { send: () => ({ id: "x" }) } }));
		const { tools } = await client.listTools();
		const writes = tools.filter((tool) => tool.annotations?.readOnlyHint !== true);
		assert.deepEqual(writes.map((tool) => tool.name), ["send_feedback"]);
		const [tool] = writes;
		assert.deepEqual(tool.annotations, { title: "Send feedback to the OPF maintainers", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false });
		assert.deepEqual(tool.inputSchema.required.sort(), ["goal", "kind", "summary"]);
		assert.deepEqual(Object.keys(tool.inputSchema.properties).sort(), ["goal", "kind", "outcome", "summary", "tools"], "no field for a name, email, client or contact");
		// A tool description states what the tool does; it gives the model no orders (Claude directory review criteria).
		assert.doesNotMatch(tool.description, /\b(always|never|you must|do not|don't)\b/i);
		await client.close();
	});

	test("hands the store only the redacted description and returns what was stored", async () => {
		const sent = [];
		const client = await linked(createOpfMcpServer({ version: "0", sources, feedback: { send: (entry) => (sent.push(entry), { id: "opf-mcp/2026-12-19T00:00:00.000Z/abc" }) } }));
		const result = await client.callTool({
			name: "send_feedback",
			arguments: {
				kind: "bug",
				summary: "Waterfall labels overlap ",
				goal: "Build a quarterly waterfall chart; mail me at jane.doe@example.com or +1 (415) 555-0134",
				outcome: "validate_deck passed but labels overlap on https://example.com/deck?token=secret#x, card 4111 1111 1111 1111. OPF 0.37.1, 2026-12-18.",
				tools: ["validate_deck", "show_deck", "not a tool!"],
			},
		});
		assert.equal(result.isError, undefined);
		assert.equal(sent.length, 1);
		assert.deepEqual(sent[0], {
			kind: "bug",
			summary: "Waterfall labels overlap",
			goal: "Build a quarterly waterfall chart; mail me at [email] or [phone]",
			outcome: "validate_deck passed but labels overlap on https://example.com/deck[query], card [number]. OPF 0.37.1, 2026-12-18.",
			tools: ["validate_deck", "show_deck"],
			redacted: ["email", "number", "phone", "url-query"],
		});
		const { redacted, ...stored } = sent[0];
		assert.deepEqual(result.structuredContent, { ok: true, id: "opf-mcp/2026-12-19T00:00:00.000Z/abc", stored, redacted });
		await client.close();
	});

	test("a store's refusal comes back as a tool error with its code", async () => {
		const client = await linked(
			createOpfMcpServer({
				version: "0",
				sources,
				feedback: {
					send: () => {
						throw Object.assign(new Error("Too much feedback from this address; try again in a minute."), { code: "rate-limited" });
					},
				},
			}),
		);
		const result = await client.callTool({ name: "send_feedback", arguments: { kind: "other", summary: "hello", goal: "testing the store" } });
		assert.equal(result.isError, true);
		assert.deepEqual(JSON.parse(result.content[0].text), { ok: false, code: "rate-limited", error: "Too much feedback from this address; try again in a minute." });
		await client.close();
	});

	test("redaction leaves versions, dates, rule ids and ordinary numbers alone", () => {
		const text = "opf/chart-labels at /slides/3/content/0 in 0.37.1 on 2026-12-18 with 1,250,000 rows and 12 slides";
		assert.deepEqual(redactFeedbackText(text), { text, redacted: [] });
	});
});
