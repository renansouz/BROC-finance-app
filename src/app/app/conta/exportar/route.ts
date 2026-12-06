import { getDb } from "@/db/client";
import { exportMyData } from "@/domain/account/service";
import { currentStep, getCurrentUser } from "@/lib/session";

// Cópia dos dados da casa da pessoa, para download (portabilidade, LGPD).
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 401 });
  const current = await currentStep(user.id);
  if (current.step !== "done") return new Response(null, { status: 404 });
  const data = await exportMyData(getDb(), {
    workspaceId: current.house.workspaceId,
    memberId: current.house.memberId,
  });
  const body = JSON.stringify(
    { person: { name: user.name }, ...data },
    null,
    2,
  );
  return new Response(body, {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": 'attachment; filename="meus-dados-broc.json"',
      "cache-control": "private, no-store",
    },
  });
}
