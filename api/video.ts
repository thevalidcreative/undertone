import { videoResponse } from "./_feeds.ts";
export const GET = (req: Request) => videoResponse(new URL(req.url).searchParams.get("id"));
