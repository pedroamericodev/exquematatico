import { NextResponse, type NextRequest } from "next/server";

// Sem banco só o quadro em modo local funciona: contas, admin e transmissão levam de volta a ele.
export function proxy(request: NextRequest) {
  if (process.env.DATABASE_URL) return NextResponse.next();
  return NextResponse.redirect(new URL("/", request.url));
}

export const config = { matcher: "/((?!_next/).+)" };
