import { sql } from "drizzle-orm";
import { validate } from "uuid";
import {
  cardProfiles,
  categories,
  financialAccounts,
  holders,
  importBatches,
  incomeRules,
  installments,
  instruments,
  members,
  merchants,
  plannedBills,
  plannedIncomes,
  recurrenceRules,
  transactions,
  transfers,
  workspaces,
} from "@/db/schema";
import { type Db, type Tx, withActor } from "@/db/with-workspace";

// Conta e dados da pessoa (LGPD): levar os dados embora e apagar a conta.
//
// Excluir apaga de verdade, não marca como excluído:
//  - Se ninguém mais da casa tem login, a casa inteira é apagada (todas as tabelas com
//    workspace_id, o log de auditoria e a própria casa).
//  - Se outra pessoa da casa tem login, a casa fica para ela. A pessoa que sai perde o
//    vínculo e o nome (viram "Pessoa removida", inclusive nos meios de pagamento dela) e
//    os registros dela no log de auditoria somem. Os gastos ficam: são da casa.
// Isto roda com a conexão dona do banco, a única que consegue apagar linhas e mexer no
// log de auditoria (o papel broc_app do dia a dia só lê e escreve). Por isso fica num
// arquivo só, e só a ação da própria pessoa logada chama.

const REMOVED = "Pessoa removida";
const REMOVED_METHOD = "Meio de pessoa removida";

type Row = Record<string, unknown>;
const rowsOf = (r: unknown) => (r as { rows: Row[] }).rows;

// Tabelas da casa na ordem em que dá para apagar: quem aponta para outra vem antes.
async function houseTablesInDeleteOrder(tx: Tx): Promise<string[]> {
  const tables = rowsOf(
    await tx.execute(sql`
      select table_name from information_schema.columns
      where table_schema = 'public' and column_name = 'workspace_id'
        and table_name not in ('audit_log')
        and table_name in (select table_name from information_schema.tables
                           where table_schema = 'public' and table_type = 'BASE TABLE')`),
  ).map((r) => String(r.table_name));
  const fks = rowsOf(
    await tx.execute(sql`
      select c.conrelid::regclass::text as child, c.confrelid::regclass::text as parent
      from pg_constraint c where c.contype = 'f' and c.connamespace = 'public'::regnamespace`),
  ).map((r) => ({ child: String(r.child), parent: String(r.parent) }));
  if (!tables.every((t) => /^[a-z_]+$/.test(t)))
    throw new Error("nome de tabela inesperado");
  const left = new Set(tables);
  const order: string[] = [];
  while (left.size > 0) {
    const ready = [...left].filter(
      (t) =>
        !fks.some((f) => f.parent === t && f.child !== t && left.has(f.child)),
    );
    if (ready.length === 0) throw new Error("ciclo de chaves entre tabelas");
    for (const t of ready) {
      order.push(t);
      left.delete(t);
    }
  }
  return order;
}

// Lista de valores para "in (...)"; vazia vira "in (null)", que não casa com nada.
const inList = (values: string[]) =>
  values.length === 0
    ? sql`(null)`
    : sql`(${sql.join(
        values.map((v) => sql`${v}`),
        sql`, `,
      )})`;

async function setHouse(tx: Tx, workspaceId: string) {
  await tx.execute(
    sql`select set_config('app.workspace_id', ${workspaceId}, true)`,
  );
  await tx.execute(sql`select set_config('app.member_id', '', true)`);
}

async function purgeHouse(tx: Tx, workspaceId: string) {
  await setHouse(tx, workspaceId);
  for (const table of await houseTablesInDeleteOrder(tx)) {
    await tx.execute(
      sql`delete from ${sql.raw(`public."${table}"`)} where workspace_id = ${workspaceId}`,
    );
  }
  await tx.execute(
    sql`delete from public.workspaces where id = ${workspaceId}`,
  );
  // O log por último: os apagamentos acima ainda escrevem nele.
  await tx.execute(
    sql`delete from public.audit_log where workspace_id = ${workspaceId}`,
  );
}

async function leaveHouse(
  tx: Tx,
  workspaceId: string,
  memberId: string,
  userId: string,
) {
  await setHouse(tx, workspaceId);
  const holderIds = rowsOf(
    await tx.execute(
      sql`select id from public.holders where workspace_id = ${workspaceId} and member_id = ${memberId}`,
    ),
  ).map((r) => String(r.id));
  const instrumentIds = rowsOf(
    await tx.execute(
      sql`select id, account_id from public.instruments where workspace_id = ${workspaceId} and holder_id in ${inList(holderIds)}`,
    ),
  );
  const accountIds = rowsOf(
    await tx.execute(
      sql`select id from public.financial_accounts where workspace_id = ${workspaceId} and owner_member_id = ${memberId}`,
    ),
  ).map((r) => String(r.id));
  await tx.execute(
    sql`update public.invites set accepted_by_user_id = null where workspace_id = ${workspaceId} and accepted_by_user_id = ${userId}`,
  );
  await tx.execute(
    sql`update public.members set user_id = null, display_name = ${REMOVED} where id = ${memberId}`,
  );
  await tx.execute(
    sql`update public.holders set name = ${REMOVED} where workspace_id = ${workspaceId} and member_id = ${memberId}`,
  );
  await tx.execute(
    sql`update public.instruments set name = ${REMOVED_METHOD} where workspace_id = ${workspaceId} and holder_id in ${inList(holderIds)}`,
  );
  await tx.execute(
    sql`update public.financial_accounts set name = ${REMOVED_METHOD} where workspace_id = ${workspaceId} and owner_member_id = ${memberId}`,
  );
  // Log de auditoria: some o que guardou o nome antigo e a autoria da pessoa.
  const ids = [
    memberId,
    ...holderIds,
    ...accountIds,
    ...instrumentIds.map((r) => String(r.id)),
  ];
  await tx.execute(
    sql`delete from public.audit_log where workspace_id = ${workspaceId}
        and table_name in ('members','holders','financial_accounts','instruments')
        and row_id in ${inList(ids)}`,
  );
  await tx.execute(
    sql`update public.audit_log set actor_member_id = null where workspace_id = ${workspaceId} and actor_member_id = ${memberId}`,
  );
}

export async function deleteAccount(
  db: Db,
  userId: string,
): Promise<{ deletedHouses: number; leftHouses: number }> {
  if (!validate(userId)) throw new RangeError("id do usuário inválido");
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
    // Só esta transação pode mexer no log de auditoria (migração 0018).
    await tx.execute(sql`select set_config('app.erasure', 'on', true)`);
    const mine = rowsOf(
      await tx.execute(
        sql`select id, workspace_id from public.members where user_id = ${userId}`,
      ),
    );
    let deletedHouses = 0;
    let leftHouses = 0;
    for (const m of mine) {
      const workspaceId = String(m.workspace_id);
      await setHouse(tx, workspaceId);
      const [others] = rowsOf(
        await tx.execute(
          sql`select count(*)::int as n from public.members
              where workspace_id = ${workspaceId} and user_id is not null
                and user_id <> ${userId} and deleted_at is null`,
        ),
      );
      if (Number(others?.n ?? 0) === 0) {
        await purgeHouse(tx, workspaceId);
        deletedHouses += 1;
      } else {
        await leaveHouse(tx, workspaceId, String(m.id), userId);
        leftHouses += 1;
      }
    }
    const [user] = rowsOf(
      await tx.execute(sql`select email from auth."user" where id = ${userId}`),
    );
    if (user) {
      await tx.execute(
        sql`delete from auth.verification where identifier = ${String(user.email)}`,
      );
    }
    // Sessões e contas de login saem junto (cascade).
    await tx.execute(sql`delete from auth."user" where id = ${userId}`);
    return { deletedHouses, leftHouses };
  });
}

// Tudo o que a pessoa enxerga na casa dela, em JSON (portabilidade). Sem token de
// convite e sem nada de outra casa: a consulta roda com o isolamento por casa.
export async function exportMyData(
  db: Db,
  actor: { workspaceId: string; memberId: string },
) {
  return withActor(db, actor, async (tx) => ({
    exportedAt: new Date().toISOString(),
    workspace: await tx.select().from(workspaces),
    members: await tx.select().from(members),
    holders: await tx.select().from(holders),
    financialAccounts: await tx.select().from(financialAccounts),
    instruments: await tx.select().from(instruments),
    cardProfiles: await tx.select().from(cardProfiles),
    categories: await tx.select().from(categories),
    merchants: await tx.select().from(merchants),
    transactions: await tx.select().from(transactions),
    transfers: await tx.select().from(transfers),
    installments: await tx.select().from(installments),
    recurrenceRules: await tx.select().from(recurrenceRules),
    plannedBills: await tx.select().from(plannedBills),
    incomeRules: await tx.select().from(incomeRules),
    plannedIncomes: await tx.select().from(plannedIncomes),
    importBatches: await tx.select().from(importBatches),
  }));
}
