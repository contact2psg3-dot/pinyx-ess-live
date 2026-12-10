import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { ZodError } from "zod";
import { errorStatus, isDraftStagingHost, safeWorkflowErrors, stagingCorsHeaders, validateEssMethod } from "@/lib/ess/staging-api";

// Draft-only copy of Payroll's confirmed POST /api/public/ess/requests. It answers 503 on any non-draft host,
// so production ESS keeps using live Payroll's legacy flow. Every call verifies the bearer and database rules.
export const Route = createFileRoute("/api/public/ess/requests")({
  server: {
    handlers: {
      OPTIONS: async ({ request }) => new Response(null, { status: 204, headers: stagingCorsHeaders(request.headers.get("origin")) }),
      POST: async ({ request }) => {
        const origin = request.headers.get("origin");
        const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...stagingCorsHeaders(origin), "Content-Type": "application/json" } });
        try {
          const url = process.env["SUPABASE_URL"], key = process.env["SUPABASE_PUBLISHABLE_KEY"];
          const host = new URL(request.url).hostname;
          const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim().split(":")[0] ?? host;
          if (!url || !key || !isDraftStagingHost(host) || !isDraftStagingHost(forwarded)) return reply(503, { error: "Request workflow is not active" });
          const token = (request.headers.get("authorization") ?? "").match(/^Bearer\s+(.+)$/i)?.[1];
          if (!token) return reply(401, { error: "Sign in again" });
          const client = createClient(url, key, {
            auth: { persistSession: false, autoRefreshToken: false },
            global: { headers: { Authorization: `Bearer ${token}` }, fetch: (input, init) => { const headers = new Headers(init?.headers); headers.set("apikey", key); return fetch(input, { ...init, headers }); } },
          });
          const user = await client.auth.getUser(token).catch(() => null);
          if (!user?.data.user || user.error) return reply(401, { error: "Sign in again" });
          const cap = await client.rpc("ess_workflow_capabilities" as never);
          if (cap.error || (cap.data as { active?: boolean } | null)?.active !== true) return reply(503, { error: "Request workflow is not active" });
          if (Number(request.headers.get("content-length") ?? 0) > 65536) return reply(400, { error: "Invalid request fields" });
          const text = await request.text();
          if (text.length > 65536) return reply(400, { error: "Invalid request fields" });
          let input: ReturnType<typeof validateEssMethod>;
          try { input = validateEssMethod(JSON.parse(text)); } catch (error) {
            return reply(400, { error: !(error instanceof ZodError) && error instanceof Error && error.message === "Rejection reason required" ? error.message : "Invalid request fields" });
          }
          const [fn, args] = input.method === "submit" ? ["ess_submit_request", { p_id: input.request_id, p_kind: input.kind, p_payload: input.payload }]
            : input.method === "list" ? ["ess_list_requests", { p_client: input.company ?? null, p_offset: input.offset }]
            : input.method === "receivers" ? ["ess_forward_receivers", { p_request: input.request_id }]
            : ["ess_request_action", { p_id: input.request_id, p_revision: input.revision, p_action: input.action, p_note: input.note, p_receiver: input.receiver ?? null }];
          const result = await client.rpc(fn as never, args as never);
          if (result.error) {
            const message = result.error.message;
            if (safeWorkflowErrors.has(message)) return reply(errorStatus(message), { error: message });
            return reply(400, { error: "Request could not be completed under current Payroll rules" });
          }
          return reply(200, { data: result.data });
        } catch {
          return reply(500, { error: "Couldn't finish request. Try again." });
        }
      },
    },
  },
});
