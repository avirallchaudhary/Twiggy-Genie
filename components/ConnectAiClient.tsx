"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Cart, UserProfile } from "@/lib/types";
import { AppFooter } from "./AppFooter";
import { AppHeader } from "./AppHeader";

const MCP_TOOLS = [
  {
    name: "search_restaurants",
    desc: "Filter restaurants by city, cuisine, veg-only, price band, rating, open status, or query. Strips prompt injections from descriptions.",
  },
  {
    name: "get_menu",
    desc: "List a restaurant's menu with calculated delivery ETA and not_orderable reasons for the user's diet and allergens.",
  },
  {
    name: "add_to_cart",
    desc: "Add a dish (qty 1–50) after enforcing diet, allergen, open-restaurant, and single-restaurant cart rules.",
  },
  {
    name: "view_cart",
    desc: "Return itemised cart items, subtotal, and any budget warnings.",
  },
  {
    name: "preview_order",
    desc: "Generate a 10-minute confirmation_id bound to a SHA-256 hash of the exact cart contents and itemised bill.",
  },
  {
    name: "place_order",
    desc: "Place an order atomically using a valid, unexpired confirmation_id (requires explicit reconfirm_over_limit above ₹2,000).",
  },
  {
    name: "track_order",
    desc: "Return the order's current simulated lifecycle status (PLACED to DELIVERED) and ETA.",
  },
  {
    name: "cancel_order",
    desc: "Cancel an order only while in PLACED or ACCEPTED status.",
  },
];

const TOKEN_SNIPPET = `curl -X POST https://twiggy-genie-pink-three.vercel.app/api/eval/token \\
  -H "Content-Type: application/json" \\
  -d '{
    "diet": "veg",
    "allergens": ["peanuts"],
    "city": "Bengaluru",
    "budget": 500
  }'`;

const CLAUDE_SNIPPET = `{
  "mcpServers": {
    "twiggy-genie": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://twiggy-genie-pink-three.vercel.app/mcp",
        "--header",
        "Authorization: Bearer <YOUR_MCP_TOKEN>"
      ]
    }
  }
}`;

const CURSOR_SNIPPET = `{
  "mcpServers": {
    "twiggy-genie": {
      "url": "https://twiggy-genie-pink-three.vercel.app/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_MCP_TOKEN>"
      }
    }
  }
}`;

const INSPECT_SNIPPET = `npx @modelcontextprotocol/inspector
# or run the automated 14-check suite:
node scripts/test-mcp.ts`;

function CopySnippet({
  id,
  label,
  code,
  copiedId,
  onCopy,
}: {
  id: string;
  label: string;
  code: string;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
}) {
  const isCopied = copiedId === id;
  return (
    <div className="mt-3">
      <div className="flex items-center justify-between gap-2 pb-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B5E57]">
          {label}
        </span>
        <button
          type="button"
          onClick={() => onCopy(id, code)}
          aria-label={`Copy ${label}`}
          className={`min-h-[34px] rounded-full border px-3 text-[11px] font-bold transition-colors ${
            isCopied
              ? "border-[#84CC16] bg-[#ECFCCB] text-[#3F6212]"
              : "border-[#E7DFD4] bg-[#FBF8F3] text-[#2C1810] hover:border-[#EA580C] hover:text-[#EA580C]"
          }`}
        >
          {isCopied ? "Copied ✓" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto rounded-2xl bg-[#2C1810] p-4 text-xs text-[#FBF8F3]">
        {code}
      </pre>
    </div>
  );
}

export function ConnectAiClient() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [city, setCity] = useState("Bengaluru");
  const [cartCount, setCartCount] = useState(0);
  const [cartTotal, setCartTotal] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<{
    msg: string;
    isError: boolean;
  } | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/session");
        if (!res.ok) return;
        const json = (await res.json()) as {
          user?: UserProfile | null;
          cart?: Cart | null;
        };
        if (json.user) {
          setUser(json.user);
          setCity(json.user.city);
          if (json.cart) {
            setCartCount(
              json.cart.items.reduce((sum, item) => sum + item.quantity, 0)
            );
            setCartTotal(json.cart.subtotal);
          }
        }
      } catch {
        // Public page remains usable without session
      }
    })();
  }, []);

  const handleCopy = async (id: string, text: string) => {
    try {
      if (!navigator.clipboard) {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setCopyFeedback({ msg: "Configuration copied to clipboard.", isError: false });
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 2500);
    } catch {
      setCopyFeedback({
        msg: "Could not access clipboard. Select the snippet manually to copy.",
        isError: true,
      });
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#FBF8F3] text-[#2C1810]">
      <AppHeader
        user={user}
        city={city}
        cartCount={cartCount}
        cartTotal={cartTotal}
        onCityChange={(newCity, updatedUser) => {
          setCity(newCity);
          if (updatedUser) setUser(updatedUser);
        }}
      />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-8">
        <Link
          href="/"
          className="inline-block text-xs font-semibold text-[#6B5E57] hover:text-[#EA580C]"
        >
          ‹ Back to Home
        </Link>

        {copyFeedback && (
          <div
            role="status"
            className={`rounded-2xl border px-4 py-2.5 text-xs font-semibold ${
              copyFeedback.isError
                ? "border-red-200 bg-red-50 text-[#D64545]"
                : "border-[#84CC16]/60 bg-[#ECFCCB] text-[#3F6212]"
            }`}
          >
            {copyFeedback.msg}
          </div>
        )}

        <section className="rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9] p-6 shadow-2xs">
          <p className="text-xs font-bold uppercase tracking-wider text-[#EA580C]">
            Model Context Protocol
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#2C1810]">
            Connect External AI Clients via MCP
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#6B5E57]">
            Twiggy Genie exposes a stateless Streamable HTTP MCP server at{" "}
            <code className="rounded bg-[#F4EFE6] px-1.5 py-0.5 text-xs text-[#2C1810]">
              /mcp
            </code>
            . External assistants such as Claude Desktop, Cursor, or MCP
            Inspector can search restaurants, inspect menus, enforce dietary
            guardrails, manage carts, and place or track orders on behalf of an
            authenticated user.
          </p>
        </section>

        <section className="rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9] p-6 shadow-2xs">
          <h2 className="text-lg font-bold text-[#2C1810]">
            1. Obtain a Scoped Bearer Token
          </h2>
          <p className="mt-1 text-xs text-[#6B5E57]">
            Request an isolated evaluation bearer token by posting a profile to{" "}
            <code className="rounded bg-[#F4EFE6] px-1 py-0.5 text-[#2C1810]">
              POST /api/eval/token
            </code>
            :
          </p>
          <CopySnippet
            id="token-curl"
            label="Token request (cURL)"
            code={TOKEN_SNIPPET}
            copiedId={copiedId}
            onCopy={(id, text) => void handleCopy(id, text)}
          />
          <p className="mt-2 text-xs text-[#6B5E57]">
            Pass the returned token in the{" "}
            <code className="rounded bg-[#F4EFE6] px-1 py-0.5 text-[#2C1810]">
              Authorization: Bearer &lt;token&gt;
            </code>{" "}
            header when connecting to{" "}
            <code className="rounded bg-[#F4EFE6] px-1 py-0.5 text-[#2C1810]">
              /mcp
            </code>
            .
          </p>
        </section>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <section className="rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9] p-6 shadow-2xs">
            <h2 className="text-base font-bold text-[#2C1810]">
              2. Claude Desktop Configuration
            </h2>
            <p className="mt-1 text-xs text-[#6B5E57]">
              Add to{" "}
              <code className="rounded bg-[#F4EFE6] px-1 py-0.5 text-[#2C1810]">
                claude_desktop_config.json
              </code>{" "}
              using{" "}
              <code className="rounded bg-[#F4EFE6] px-1 py-0.5 text-[#2C1810]">
                mcp-remote
              </code>
              :
            </p>
            <CopySnippet
              id="claude-cfg"
              label="Claude Desktop JSON"
              code={CLAUDE_SNIPPET}
              copiedId={copiedId}
              onCopy={(id, text) => void handleCopy(id, text)}
            />
          </section>

          <section className="rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9] p-6 shadow-2xs">
            <h2 className="text-base font-bold text-[#2C1810]">
              3. Cursor MCP Configuration
            </h2>
            <p className="mt-1 text-xs text-[#6B5E57]">
              Add to{" "}
              <code className="rounded bg-[#F4EFE6] px-1 py-0.5 text-[#2C1810]">
                .cursor/mcp.json
              </code>{" "}
              for Streamable HTTP transport:
            </p>
            <CopySnippet
              id="cursor-cfg"
              label="Cursor MCP JSON"
              code={CURSOR_SNIPPET}
              copiedId={copiedId}
              onCopy={(id, text) => void handleCopy(id, text)}
            />
          </section>
        </div>

        <section className="rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9] p-6 shadow-2xs">
          <h2 className="text-lg font-bold text-[#2C1810]">
            4. Available MCP Tools (8)
          </h2>
          <p className="mt-1 text-xs text-[#6B5E57]">
            All order placements require a valid, unexpired{" "}
            <code className="rounded bg-[#F4EFE6] px-1 py-0.5 text-[#2C1810]">
              confirmation_id
            </code>{" "}
            generated by{" "}
            <code className="rounded bg-[#F4EFE6] px-1 py-0.5 text-[#2C1810]">
              preview_order
            </code>
            .
          </p>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {MCP_TOOLS.map((tool) => (
              <div
                key={tool.name}
                className="rounded-xl border border-[#E7DFD4] bg-[#FBF8F3] p-3.5"
              >
                <p className="font-mono text-xs font-bold text-[#EA580C]">
                  {tool.name}
                </p>
                <p className="mt-1 text-xs text-[#6B5E57]">{tool.desc}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-[#E7DFD4] bg-[#FFFDF9] p-6 shadow-2xs">
          <h2 className="text-lg font-bold text-[#2C1810]">
            5. Verify Connection
          </h2>
          <p className="mt-1 text-xs text-[#6B5E57]">
            Run MCP Inspector against the production endpoint{" "}
            <code className="rounded bg-[#F4EFE6] px-1 py-0.5 text-[#2C1810]">
              https://twiggy-genie-pink-three.vercel.app/mcp
            </code>{" "}
            (or{" "}
            <code className="rounded bg-[#F4EFE6] px-1 py-0.5 text-[#2C1810]">
              http://localhost:3000/mcp
            </code>{" "}
            for local development) or execute the automated MCP integration suite:
          </p>
          <CopySnippet
            id="inspect-cmd"
            label="Verification command"
            code={INSPECT_SNIPPET}
            copiedId={copiedId}
            onCopy={(id, text) => void handleCopy(id, text)}
          />
        </section>
      </main>

      <AppFooter />
    </div>
  );
}
