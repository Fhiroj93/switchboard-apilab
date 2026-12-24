import type { NextRequest } from "next/server";
import { respond } from "@/lib/practice/respond";
import { visitorAddress } from "@/lib/server/rate-limit";

const handle = async (request: NextRequest, { params }: RouteContext<"/api/practice/[[...path]]">) => respond(request, (await params).path ?? [], visitorAddress(request.headers));

export { handle as GET, handle as HEAD, handle as POST, handle as PUT, handle as PATCH, handle as DELETE, handle as OPTIONS };
