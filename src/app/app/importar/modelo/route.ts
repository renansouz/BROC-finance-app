import { SHEET_HEADER_WITH_INSTALLMENTS } from "@/domain/imports/sheet";
import { messagesFor } from "@/i18n";
import { currentStep, getCurrentUser, importsOf } from "@/lib/session";

// O modelo da planilha: o cabeçalho certo e dois exemplos com os nomes da própria pessoa.
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 401 });
  const current = await currentStep(user.id);
  if (current.step !== "done") return new Response(null, { status: 404 });
  const { methods } = await importsOf(current.house);
  const method = methods[0]?.name ?? "Pix";
  const food = messagesFor("pt-BR").categories.food;
  const leisure = messagesFor("pt-BR").categories.leisure;
  const who = current.house.kind === "family" ? "Nós" : user.name;
  const body = [
    SHEET_HEADER_WITH_INSTALLMENTS.join(";"),
    `05/12/2026;${food};${who};Mercado;120,50;${method};Comum;1`,
    `06/12/2026;${leisure};${user.name};Cinema;45,00;${method};Comum;1`,
  ].join("\r\n");
  return new Response(`﻿${body}\r\n`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="modelo-broc.csv"',
      "cache-control": "private, no-store",
    },
  });
}
