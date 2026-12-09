import { and, count, eq, isNull, sql } from "drizzle-orm";
import { validate } from "uuid";
import { z } from "zod";
import {
  categories,
  holders,
  instruments,
  members,
  workspaces,
} from "@/core/db/schema";
import { withUser } from "@/core/db/with-user";
import {
  type Db,
  type Tx,
  withActor,
  withWorkspace,
} from "@/core/db/with-workspace";
import { newId } from "@/lib/ids";

const createHouseInput = z.strictObject({
  name: z.string().trim().min(1).max(80),
  displayName: z.string().trim().min(1).max(60),
  kind: z.enum(["individual", "family"]).default("family"),
});

// Household, owner and holder in one transaction.
export async function createHouse(db: Db, userId: string, raw: unknown) {
  if (!validate(userId)) {
    throw new RangeError("createHouse expects a user UUID");
  }
  const input = createHouseInput.parse(raw);
  const workspaceId = newId();
  return withWorkspace(db, workspaceId, (tx) =>
    insertHouse(tx, workspaceId, userId, input),
  );
}

type HouseInput = z.infer<typeof createHouseInput>;

export const defaultCategories = [
  { key: "food" },
  { key: "transport" },
  { key: "housing" },
  { key: "leisure" },
  { key: "health" },
  { key: "education" },
] as const;

async function insertHouse(
  tx: Tx,
  workspaceId: string,
  userId: string,
  input: HouseInput,
) {
  const memberId = newId();
  const holderId = newId();
  await tx
    .insert(workspaces)
    .values({ id: workspaceId, name: input.name, kind: input.kind });
  await tx.insert(members).values({
    id: memberId,
    workspaceId,
    userId,
    role: "owner",
    displayName: input.displayName,
  });
  await tx.insert(holders).values({
    id: holderId,
    workspaceId,
    memberId,
    name: input.displayName,
  });
  await tx.insert(categories).values(
    defaultCategories.map((c) => ({
      id: newId(),
      workspaceId,
      systemKey: c.key,
    })),
  );
  return { workspaceId, memberId, holderId };
}

// Idempotent sign-up: a per-user advisory lock makes double submits land on the
// same household.
export async function createFirstHouse(db: Db, userId: string, raw: unknown) {
  if (!validate(userId)) {
    throw new RangeError("createFirstHouse expects a user UUID");
  }
  const input = createHouseInput.parse(raw);
  return db.transaction(async (tx) => {
    await tx.execute(sql`set local role broc_app`);
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`,
    );
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
    const [existing] = await listMyHouses(tx);
    if (existing) {
      return { workspaceId: existing.workspaceId, created: false as const };
    }
    const workspaceId = newId();
    await tx.execute(
      sql`select set_config('app.workspace_id', ${workspaceId}, true)`,
    );
    await insertHouse(tx, workspaceId, userId, input);
    return { workspaceId, created: true as const };
  });
}

export async function listMyHouses(tx: Tx) {
  return tx
    .select({
      workspaceId: workspaces.id,
      name: workspaces.name,
      kind: workspaces.kind,
      locale: workspaces.locale,
      currency: workspaces.currency,
      timezone: workspaces.timezone,
      memberId: members.id,
      role: members.role,
      displayName: members.displayName,
    })
    .from(members)
    .innerJoin(workspaces, eq(workspaces.id, members.workspaceId))
    .where(and(isNull(members.deletedAt), isNull(workspaces.deletedAt)))
    .orderBy(workspaces.name, workspaces.id);
}

const peopleInput = z.strictObject({
  names: z.array(z.string().trim().min(1).max(60)).min(1).max(8),
});

export async function addPeople(db: Db, workspaceId: string, raw: unknown) {
  const { names } = peopleInput.parse(raw);
  return withWorkspace(db, workspaceId, async (tx) => {
    const ids: string[] = [];
    for (const name of names) {
      const memberId = newId();
      await tx.insert(members).values({
        id: memberId,
        workspaceId,
        userId: null,
        role: "member",
        displayName: name,
      });
      await tx
        .insert(holders)
        .values({ id: newId(), workspaceId, memberId, name });
      ids.push(memberId);
    }
    return ids;
  });
}

export async function listPeople(tx: Tx) {
  const rows = await tx
    .select({
      memberId: members.id,
      displayName: members.displayName,
      role: members.role,
      userId: members.userId,
      holderId: holders.id,
    })
    .from(members)
    .innerJoin(
      holders,
      and(eq(holders.memberId, members.id), isNull(holders.deletedAt)),
    )
    .where(isNull(members.deletedAt))
    .orderBy(members.id);
  return rows.map(({ userId, ...r }) => ({ ...r, hasLogin: userId !== null }));
}

const categoryOrder: readonly string[] = defaultCategories.map((c) => c.key);

export async function listCategories(tx: Tx) {
  const rows = await tx
    .select({
      id: categories.id,
      systemKey: categories.systemKey,
      name: categories.name,
    })
    .from(categories)
    .where(isNull(categories.deletedAt));
  const rank = (k: string | null) =>
    k === null ? 99 : categoryOrder.indexOf(k);
  return rows.sort(
    (a, b) =>
      rank(a.systemKey) - rank(b.systemKey) ||
      (a.name ?? "").localeCompare(b.name ?? ""),
  );
}

export type OnboardingStep =
  | { step: "kind" }
  | {
      step: "people" | "payment" | "done";
      house: Awaited<ReturnType<typeof listMyHouses>>[number];
    };

// The onboarding step comes from the data, no state column.
export async function onboardingStep(
  db: Db,
  userId: string,
): Promise<OnboardingStep> {
  const [house] = await withUser(db, userId, (tx) => listMyHouses(tx));
  if (!house) return { step: "kind" };
  const { people, methods } = await withWorkspace(
    db,
    house.workspaceId,
    async (tx) => {
      const [p] = await tx
        .select({ n: count() })
        .from(members)
        .where(isNull(members.deletedAt));
      const [m] = await tx
        .select({ n: count() })
        .from(instruments)
        .innerJoin(holders, eq(holders.id, instruments.holderId))
        .where(
          and(
            isNull(instruments.deletedAt),
            eq(holders.memberId, house.memberId),
          ),
        );
      return { people: p?.n ?? 0, methods: m?.n ?? 0 };
    },
  );
  if (house.kind === "family" && people < 2) return { step: "people", house };
  if (methods === 0) return { step: "payment", house };
  return { step: "done", house };
}

const personName = z.string().trim().min(1).max(60);

export async function renameMember(
  db: Db,
  actor: { workspaceId: string; memberId: string },
  rawName: string,
) {
  const name = personName.parse(rawName);
  await withActor(db, actor, async (tx) => {
    await tx
      .update(members)
      .set({ displayName: name })
      .where(and(eq(members.id, actor.memberId), isNull(members.deletedAt)));
    await tx
      .update(holders)
      .set({ name })
      .where(
        and(eq(holders.memberId, actor.memberId), isNull(holders.deletedAt)),
      );
  });
}
