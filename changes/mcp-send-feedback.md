---
type: added
packages: [mcp]
---
`send_feedback`, the server's first write tool: a host that passes `feedback: { send }` to `createOpfMcpServer` offers it, and the stdio server does not. It hands the host a report of the task (kind, summary, what was attempted, what happened, the tools involved) with email addresses, phone numbers, URL query strings, tokens, IP addresses, home-directory user names and long numbers replaced (in linear time), and the store's own error text is never passed to the model, and nothing about the person or client. `redactFeedbackText` and the types `OpfFeedback`, `FeedbackEntry` and `FeedbackKind` are exported.
