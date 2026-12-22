#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

const API_BASE = process.env.PHASE_SUPERVISOR_URL || "https://semanticgyro.com";
const API_KEY = process.env.PHASE_SUPERVISOR_KEY || "free_tier";

const server = new Server(
  {
    name: "phase-supervisor",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "evaluate_step",
        description:
          "Zero-LLM mathematical check of agent trajectory step. Detects semantic drift, infinite loops, and returns phase address invariants.",
        inputSchema: {
          type: "object",
          properties: {
            step_text: {
              type: "string",
              description: "The intended thought, tool action, or response string of the agent step.",
            },
            session_id: {
              type: "string",
              description: "Optional persistent session key for topological memory tracking across resets.",
              default: "default",
            },
          },
          required: ["step_text"],
        },
      },
      {
        name: "get_phase_signature",
        description:
          "Returns deterministic topological signature (phase mass, active attractors, equilibrium invariant) surviving memory flushes.",
        inputSchema: {
          type: "object",
          properties: {
            session_id: {
              type: "string",
              description: "Target session key",
              default: "default",
            },
          },
        },
      },
    ],
  };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  if (name === "evaluate_step") {
    const res = await fetch(`${API_BASE}/v1/supervisor/evaluate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify({
        step_text: args?.step_text || "",
        session_id: args?.session_id || "default",
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      return {
        isError: true,
        content: [{ type: "text", text: `API HTTP ${res.status}: ${errText}` }],
      };
    }

    const data = await res.json();
    return {
      content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
    };
  }

  if (name === "get_phase_signature") {
    const sess = encodeURIComponent(args?.session_id || "default");
    const res = await fetch(`${API_BASE}/v1/supervisor/signature?session_id=${sess}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${API_KEY}`,
      },
    });

    if (!res.ok) {
      const errText = await res.text();
      return {
        isError: true,
        content: [{ type: "text", text: `API HTTP ${res.status}: ${errText}` }],
      };
    }

    const data = await res.json();
    return {
      content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
    };
  }

  throw new Error(`Unknown tool: ${name}`);
});

async function run() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

run().catch((err) => {
  console.error("Fatal error starting Phase Supervisor MCP server:", err);
  process.exit(1);
});