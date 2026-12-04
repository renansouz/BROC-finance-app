import { and, eq, isNull } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { invites, members } from "@/db/schema";
import { withUser } from "@/db/with-user";
import { withWorkspace } from "@/db/with-workspace";
import {
  addPeople,
  createFirstHouse,
  listMyHouses,
  listPeople,
  onboardingStep,
} from "@/domain/households/service";
import {
  acceptInvite,
  createInvite,
  InviteError,
  previewInvite,
} from "@/domain/invites/service";
import { newId } from "@/lib/ids";
import { addAuthUser, resetTestDatabase } from "./helpers/test-db";

let ctx: Awaited<ReturnType<typeof resetTestDatabase>>;
beforeAll(async () => {
  ctx = await resetTestDatabase();
});
afterAll(async () => {
  await ctx.pool.end();
});

async function family() {
  const userId = newId();
  await addAuthUser(ctx.db, userId);
  const { workspaceId } = await createFirstHouse(ctx.db, userId, {
    name: "Casa Teste",
    displayName: "Renan",
    kind: "family",
  });
  await addPeople(ctx.db, workspaceId, { names: ["Nicole"] });
  const people = await withWorkspace(ctx.db, workspaceId, (tx) =>
    listPeople(tx),
  );
  const owner = people.find((p) => p.hasLogin);
  const nicole = people.find((p) => p.displayName === "Nicole");
  if (!owner || !nicole) throw new Error("cenário incompleto");
  return {
    userId,
    workspaceId,
    ownerId: owner.memberId,
    nicoleId: nicole.memberId,
  };
}

async function newUser() {
  const id = newId();
  await addAuthUser(ctx.db, id);
  return id;
}

function codeOf(p: Promise<unknown>) {
  return p.then(
    () => "ok",
    (e) => (e instanceof InviteError ? e.code : `outro: ${String(e)}`),
  );
}

describe("criar convite", () => {
  it("devolve um token e guarda só o hash dele", async () => {
    const f = await family();
    const { token, expiresAt } = await createInvite(
      ctx.db,
      f.workspaceId,
      f.ownerId,
      f.nicoleId,
    );
    expect(token.length).toBeGreaterThanOrEqual(40);
    const rows = await withWorkspace(ctx.db, f.workspaceId, (tx) =>
      tx.select().from(invites),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.tokenHash).not.toContain(token);
    expect(rows[0]?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    const days = (expiresAt.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThanOrEqual(7);
  });

  it("recusa pessoa que já tem login e pessoa que não existe", async () => {
    const f = await family();
    expect(
      await codeOf(createInvite(ctx.db, f.workspaceId, f.ownerId, f.ownerId)),
    ).toBe("member_has_login");
    expect(
      await codeOf(createInvite(ctx.db, f.workspaceId, f.ownerId, newId())),
    ).toBe("member_not_found");
  });

  it("só quem já tem login convida", async () => {
    const f = await family();
    expect(
      await codeOf(createInvite(ctx.db, f.workspaceId, f.nicoleId, f.nicoleId)),
    ).toBe("forbidden");
  });

  it("não convida alguém de outra casa", async () => {
    const a = await family();
    const b = await family();
    expect(
      await codeOf(createInvite(ctx.db, a.workspaceId, a.ownerId, b.nicoleId)),
    ).toBe("member_not_found");
  });

  it("um convite novo cancela o anterior da mesma pessoa", async () => {
    const f = await family();
    const first = await createInvite(
      ctx.db,
      f.workspaceId,
      f.ownerId,
      f.nicoleId,
    );
    const second = await createInvite(
      ctx.db,
      f.workspaceId,
      f.ownerId,
      f.nicoleId,
    );
    expect(await codeOf(previewInvite(ctx.db, first.token))).toBe(
      "invite_invalid",
    );
    expect(await codeOf(previewInvite(ctx.db, second.token))).toBe("ok");
  });
});

describe("ver o convite antes de entrar", () => {
  it("mostra o nome da casa e o da pessoa, nada mais", async () => {
    const f = await family();
    const { token } = await createInvite(
      ctx.db,
      f.workspaceId,
      f.ownerId,
      f.nicoleId,
    );
    expect(await previewInvite(ctx.db, token)).toEqual({
      houseName: "Casa Teste",
      personName: "Nicole",
      inviterName: "Renan",
    });
  });

  it("token inventado, vazio ou torto dá sempre o mesmo erro", async () => {
    for (const t of ["", "x", "a".repeat(43), "../../etc", "é".repeat(50)]) {
      expect(await codeOf(previewInvite(ctx.db, t))).toBe("invite_invalid");
    }
  });
});

describe("aceitar convite", () => {
  it("liga o login à pessoa que já existia, com os dados dela intactos", async () => {
    const f = await family();
    const nicoleUser = await newUser();
    const { token } = await createInvite(
      ctx.db,
      f.workspaceId,
      f.ownerId,
      f.nicoleId,
    );
    const r = await acceptInvite(ctx.db, nicoleUser, token);
    expect(r).toEqual({ workspaceId: f.workspaceId, memberId: f.nicoleId });
    const houses = await withUser(ctx.db, nicoleUser, (tx) => listMyHouses(tx));
    expect(houses.map((h) => [h.workspaceId, h.memberId])).toEqual([
      [f.workspaceId, f.nicoleId],
    ]);
    const people = await withWorkspace(ctx.db, f.workspaceId, (tx) =>
      listPeople(tx),
    );
    expect(people.every((p) => p.hasLogin)).toBe(true);
    expect(
      people.find((p) => p.memberId === f.nicoleId)?.holderId,
    ).toBeTruthy();
  });

  it("depois de aceitar, ela cai no passo de formas de pagamento", async () => {
    const f = await family();
    const nicoleUser = await newUser();
    const { token } = await createInvite(
      ctx.db,
      f.workspaceId,
      f.ownerId,
      f.nicoleId,
    );
    await acceptInvite(ctx.db, nicoleUser, token);
    const s = await onboardingStep(ctx.db, nicoleUser);
    expect(s.step).toBe("payment");
  });

  it("vale uma vez só", async () => {
    const f = await family();
    const { token } = await createInvite(
      ctx.db,
      f.workspaceId,
      f.ownerId,
      f.nicoleId,
    );
    await acceptInvite(ctx.db, await newUser(), token);
    expect(await codeOf(acceptInvite(ctx.db, await newUser(), token))).toBe(
      "invite_invalid",
    );
    expect(await codeOf(previewInvite(ctx.db, token))).toBe("invite_invalid");
  });

  it("duas pessoas aceitando ao mesmo tempo: só uma entra", async () => {
    const f = await family();
    const { token } = await createInvite(
      ctx.db,
      f.workspaceId,
      f.ownerId,
      f.nicoleId,
    );
    const [u1, u2] = [await newUser(), await newUser()];
    const results = await Promise.all([
      codeOf(acceptInvite(ctx.db, u1, token)),
      codeOf(acceptInvite(ctx.db, u2, token)),
    ]);
    expect(results.sort()).toEqual(["invite_invalid", "ok"]);
    const linked = await withWorkspace(ctx.db, f.workspaceId, (tx) =>
      tx
        .select({ userId: members.userId })
        .from(members)
        .where(and(eq(members.id, f.nicoleId), isNull(members.deletedAt))),
    );
    expect(linked).toHaveLength(1);
    expect([u1, u2]).toContain(linked[0]?.userId);
  });

  it("recusa convite vencido", async () => {
    const f = await family();
    const { token } = await createInvite(
      ctx.db,
      f.workspaceId,
      f.ownerId,
      f.nicoleId,
    );
    await ctx.pool.query(
      "update invites set expires_at = now() - interval '1 second' where workspace_id = $1",
      [f.workspaceId],
    );
    expect(await codeOf(previewInvite(ctx.db, token))).toBe("invite_invalid");
    expect(await codeOf(acceptInvite(ctx.db, await newUser(), token))).toBe(
      "invite_invalid",
    );
  });

  it("o dono não aceita o próprio convite (já está na casa)", async () => {
    const f = await family();
    const { token } = await createInvite(
      ctx.db,
      f.workspaceId,
      f.ownerId,
      f.nicoleId,
    );
    expect(await codeOf(acceptInvite(ctx.db, f.userId, token))).toBe(
      "already_member",
    );
    // e o convite continua valendo para quem deve usar
    expect(await codeOf(previewInvite(ctx.db, token))).toBe("ok");
  });

  it("recusa se a pessoa ganhou login por outro caminho", async () => {
    const f = await family();
    const { token } = await createInvite(
      ctx.db,
      f.workspaceId,
      f.ownerId,
      f.nicoleId,
    );
    await ctx.pool.query("update members set user_id = $1 where id = $2", [
      await newUser(),
      f.nicoleId,
    ]);
    expect(await codeOf(acceptInvite(ctx.db, await newUser(), token))).toBe(
      "invite_invalid",
    );
  });
});

describe("isolamento do convite", () => {
  it("quem só tem o hash não lê convites de outras casas nem lista todos", async () => {
    const a = await family();
    const b = await family();
    await createInvite(ctx.db, a.workspaceId, a.ownerId, a.nicoleId);
    await createInvite(ctx.db, b.workspaceId, b.ownerId, b.nicoleId);
    const seenFromB = await withWorkspace(ctx.db, b.workspaceId, (tx) =>
      tx.select().from(invites),
    );
    expect(seenFromB).toHaveLength(1);
    expect(seenFromB[0]?.workspaceId).toBe(b.workspaceId);
    // sem casa e sem hash definidos, nenhuma linha aparece
    const none = await withUser(ctx.db, a.userId, (tx) =>
      tx.select().from(invites),
    );
    expect(none).toHaveLength(0);
  });

  it("o aceite registra quem aceitou e quando", async () => {
    const f = await family();
    const u = await newUser();
    const { token } = await createInvite(
      ctx.db,
      f.workspaceId,
      f.ownerId,
      f.nicoleId,
    );
    await acceptInvite(ctx.db, u, token);
    const [row] = await withWorkspace(ctx.db, f.workspaceId, (tx) =>
      tx.select().from(invites),
    );
    expect(row?.acceptedByUserId).toBe(u);
    expect(row?.acceptedAt).toBeInstanceOf(Date);
  });
});
