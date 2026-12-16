import { staffSession } from "../../../lib/staff-auth";
import { quota, sameOrigin, reject } from "../../../lib/security";
import { visitorLog } from "../../../lib/visitor-log";
type Entry = { id: string; visitor_name: string; visited_at: string };

function rtf(value: string) {
  return value.replace(/[\\{}\u0080-\uffff]/g, character => {
    const code = character.charCodeAt(0);
    return code < 128 ? "\\" + character : "\\u" + (code > 32767 ? code - 65536 : code) + "?";
  });
}

export async function POST(request: Request) {
  if(!sameOrigin(request))return reject("Invalid origin.",403);
  const staff=await staffSession();if(!staff)return reject("Staff sign-in required.",401);
  const limited=await quota(request.headers,"staff-action",staff.actor);if(limited)return limited;

  try {
    const lines: string[] = [];
    let before: Entry | undefined;
    const deadline=Date.now()+15000;
    for (let pages=0;pages<10;pages++) {
      if(Date.now()>deadline)throw new Error("Export time limit");
      const page = await visitorLog({
        p_before_date: before?.visited_at ?? null,
        p_before_id: before?.id ?? null,
      }) as Entry[];
      if(!Array.isArray(page)||page.length>500)throw new Error("Invalid log page");
      for (const entry of page) {
        if(typeof entry.visitor_name!=="string"||entry.visitor_name.length>120)throw new Error("Invalid log entry");
        const time = new Date(entry.visited_at).toISOString().replace("T", " ").slice(0, 19);
        lines.push(rtf(entry.visitor_name) + "\\tab " + time + " UTC\\par");
      }
      if (page.length < 500) break;
      const next=page.at(-1); if(!next||next.id===before?.id)throw new Error("Cursor did not advance");
      before=next;
      if(pages===9)throw new Error("Export exceeds 5000 rows");
    }
    return new Response(
      "{\\rtf1\\ansi\\uc1\\fs24\\b Visitor log\\b0\\par Name\\tab Date and time (UTC)\\par " +
      lines.join("\n") + "}",
      { headers: {
        "Content-Type": "application/rtf",
        "Content-Disposition": 'attachment; filename="visitor-log.rtf"',
        "Cache-Control": "private, no-store",
      } },
    );
  } catch {
    return Response.json({ error: "Could not download the visitor log." }, { status: 503 });
  }
}
