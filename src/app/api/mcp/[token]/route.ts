import { createMcpHandler } from "mcp-handler";
import { isValidMcpToken } from "@/features/mcp/check-token";
import { registerSearchCourts } from "@/features/mcp/register-search-courts";

// Remote MCP endpoint for the owner's Claude. The secret lives in the path
// because claude.ai's connector form has no field for a custom header.
const mcp = createMcpHandler((server) => registerSearchCourts(server), {
  serverInfo: { name: "courts-aggregator", version: "0.1.0" },
});

type Ctx = { params: Promise<{ token: string }> };

// A wrong or missing secret gets a bare 404, so the URL doesn't even
// advertise that something lives here.
async function handle(req: Request, { params }: Ctx): Promise<Response> {
  const { token } = await params;
  if (!isValidMcpToken(token, process.env.MCP_SECRET))
    return new Response(null, { status: 404 });
  return mcp(req);
}

export { handle as GET, handle as POST, handle as DELETE };
