import { searchResponse } from "./_feeds.ts";
export const GET = (req: Request) => { const p = new URL(req.url).searchParams; return searchResponse(p.get("q"), p.get("full") === "1", p.get("words") !== "0"); };
