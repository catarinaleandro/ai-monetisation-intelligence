import { quota } from "../../../../../lib/security";
import { cookies } from "next/headers";
import { assessmentCookie, assessmentId, readSavedAssessment } from "../../../../../lib/saved-assessment";

const notFound = () => Response.json({ error: "This result is unavailable in this browser." }, { status: 404 });

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const limited=await quota(_request.headers,"assessment-read");if(limited)return limited;
  const { id } = await params;
  if (!assessmentId.test(id)) return notFound();
  const token = (await cookies()).get(assessmentCookie(id))?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return notFound();
  try {
    const row = await readSavedAssessment(id, token);
    return row ? Response.json(row, { headers: { "Cache-Control": "private, no-store" } }) : notFound();
  } catch {
    return Response.json({ error: "Could not read the saved result." }, { status: 502 });
  }
}
