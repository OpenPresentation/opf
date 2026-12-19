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
		assert.match(tool.description, /report the user chose to send/);
		assert.doesNotMatch(tool.description, /no conversation/);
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

	test("redacts tokens, IP addresses, international phones and home paths", () => {
		const cases = [
			["ghp_" + "a1B2c3D4e5F6g7H8i9J0k1L2", "[token]", "token"],
			["github_pat_11ABCDEFG0abcdefghijklmnop", "[token]", "token"],
			["sk-ant-api03-abcdefghijklmnop", "[token]", "token"],
			["AKIAIOSFODNN7EXAMPLE", "[token]", "token"],
			["eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.c2lnbmF0dXJl", "[token]", "token"],
			["Authorization: Bearer abc123.def-456_xyz", "Authorization: Bearer [token]", "token"],
			["host 192.168.1.20 failed", "host [ip] failed", "ip"],
			["host 2001:db8::8a2e:370:7334 failed", "host [ip] failed", "ip"],
			["call +49 30 123456 now", "call [phone] now", "phone"],
			["in C:\\Users\\jane\\deck.json", "in C:\\Users\\[user]\\deck.json", "path"],
			["in /Users/jane/deck.json", "in /Users/[user]/deck.json", "path"],
			["in /home/jane/deck.json", "in /home/[user]/deck.json", "path"],
		];
		for (const [input, text, kind] of cases) assert.deepEqual(redactFeedbackText(input), { text, redacted: [kind] }, input);
		const same = "version 0.37.1, std::vector, 12:30:45, /slides/3";
		assert.deepEqual(redactFeedbackText(same), { text: same, redacted: [] });
	});

	test("redaction is linear: a 2,000-character adversarial field takes under 2 ms", () => {
		const inputs = ["a".repeat(2000), "a@" + "1.".repeat(999), "http://a?" + ".".repeat(1990) + "x", "+" + "1 ".repeat(1000), "1".repeat(2000), "::" + "1:".repeat(990)];
		redactFeedbackText("warm up a@b.co");
		for (const input of inputs) {
			let best = Number.POSITIVE_INFINITY;
			for (let i = 0; i < 5; i++) {
				const start = performance.now();
				redactFeedbackText(input);
				best = Math.min(best, performance.now() - start);
			}
			assert.ok(best < 2, input.slice(0, 12) + " took " + best.toFixed(2) + " ms");
		}
	});

	test("the model never sees the store's own error text, and a throwing limiter gets the same fixed message", async () => {
		for (const error of [Object.assign(new Error("KV PUT failed: namespace 069e1d45 over quota"), { code: "feedback-unavailable" }), new Error("limiter binding exploded at colo AMS"), Object.assign(new Error("x"), { code: "Weird Code!" })]) {
			const client = await linked(createOpfMcpServer({ version: "0", sources, feedback: { send: () => { throw error; } } }));
			const result = await client.callTool({ name: "send_feedback", arguments: { kind: "other", summary: "hello", goal: "testing the store" } });
			assert.equal(result.isError, true);
			const body = JSON.parse(result.content[0].text);
			assert.equal(body.error, "Feedback could not be stored.");
			assert.equal(body.code, "feedback-unavailable");
			await client.close();
		}
	});
});
