---
type: changed
packages: [opf, mcp, render]
---
The schema validators that ship precompiled (browsers, edge hosts, the MCP server's viewer) are 39% smaller: a function they held several times is now in the file once. They report exactly the same errors.
