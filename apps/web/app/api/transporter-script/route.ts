import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

export async function GET() {
  // The template contains no credentials. Google generates the key at setup.
  const script = await readFile(resolve(process.cwd(), "../../integrations/transporter/Code.gs"), "utf8");
  return new Response(script, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}
