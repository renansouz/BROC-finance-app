import { and, eq, isNull } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { invites, members } from "@/core/db/schema";
import { withUser } from "@/core/db/with-user";
import { withWorkspace } from "@/core/db/with-workspace";
import {
  addPeople,
  createFirstHouse,
  listMyHouses,
  listPeople,
  onboardingStep,
} from "@/core/households/service";
import {
  acceptInvite,
  createInvite,
  InviteError,
  previewInvite,
} from "@/core/invites/service";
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
    displayName: "Leo",
    kind: "family",
  });
  await addPeople(ctx.db, workspaceId, { names: ["Ana"] });
  const people = await withWorkspace(ctx.db, workspaceId, (tx) =>
    listPeople(tx),
  );
  const owner = people.find((p) => p.hasLogin);
  const ana = people.find((p) => p.displayName === "Ana");
  if (!owner || !ana) throw new Error("cenário incompleto");
  return {
    userId,
    workspaceId,
    ownerId: owner.memberId,
    anaId: ana.memberId,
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

describe("create invite", () => {
  it("returns a token and stores only its hash", async () => {
    const f = await family();
    const { token, expiresAt } = await createInvite(
      ctx.db,
      f.workspaceId,
      f.ownerId,
      f.anaId,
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

  it("rejects someone who already has a login and someone who doesn't exist", async () => {
    const f = await family();
    expect(
      await codeOf(createInvite(ctx.db, f.workspaceId, f.ownerId, f.ownerId)),
    ).toBe("member_has_login");
    expect(
      await codeOf(createInvite(ctx.db, f.workspaceId, f.ownerId, newId())),
    ).toBe("member_not_found");
  });

  it("only someone with a login can invite", async () => {
    const f = await family();
    expect(
      await codeOf(createInvite(ctx.db, f.workspaceId, f.anaId, f.anaId)),
    ).toBe("forbidden");
  });

  it("can't invite someone from another household", async () => {
    const a = await family();
    const b = await family();
    expect(
      await codeOf(createInvite(ctx.db, a.workspaceId, a.ownerId, b.anaId)),
    ).toBe("member_not_found");
  });

  it("a new invite cancels the previous one for the same person", async () => {
    const f = await family();
    const first = await createInvite(ctx.db, f.workspaceId, f.ownerId, f.anaId);
    const second = await createInvite(
      ctx.db,
      f.workspaceId,
      f.ownerId,
      f.anaId,
    );
    expect(await codeOf(previewInvite(ctx.db, first.token))).toBe(
      "invite_invalid",
    );
    expect(await codeOf(previewInvite(ctx.db, second.token))).toBe("ok");
  });
});

describe("preview the invite before joining", () => {
  it("shows the household name and the person's name, nothing else", async () => {
    const f = await family();
    const { token } = await createInvite(
      ctx.db,
      f.workspaceId,
      f.ownerId,
      f.anaId,
    );
    expect(await previewInvite(ctx.db, token)).toEqual({
      houseName: "Casa Teste",
      personName: "Ana",
      inviterName: "Leo",
    });
  });

  it("a made-up, empty or malformed token always gives the same error", async () => {
    for (const t of ["", "x", "a".repeat(43), "../../etc", "é".repeat(50)]) {
      expect(await codeOf(previewInvite(ctx.db, t))).toBe("invite_invalid");
    }
  });
});

describe("accept invite", () => {
  it("links the login to the existing person, with their data intact", async () => {
    const f = await family();
    const anaUser = await newUser();
    const { token } = await createInvite(
      ctx.db,
      f.workspaceId,
      f.ownerId,
      f.anaId,
    );
    const r = await acceptInvite(ctx.db, anaUser, token);
    expect(r).toEqual({ workspaceId: f.workspaceId, memberId: f.anaId });
    const houses = await withUser(ctx.db, anaUser, (tx) => listMyHouses(tx));
    expect(houses.map((h) => [h.workspaceId, h.memberId])).toEqual([
      [f.workspaceId, f.anaId],
    ]);
    const people = await withWorkspace(ctx.db, f.workspaceId, (tx) =>
      listPeople(tx),
    );
    expect(people.every((p) => p.hasLogin)).toBe(true);
    expect(people.find((p) => p.memberId === f.anaId)?.holderId).toBeTruthy();
  });

  it("after accepting, they land on the payment methods step", async () => {
    const f = await family();
    const anaUser = await newUser();
    const { token } = await createInvite(
      ctx.db,
      f.workspaceId,
      f.ownerId,
      f.anaId,
    );
    await acceptInvite(ctx.db, anaUser, token);
    const s = await onboardingStep(ctx.db, anaUser);
    expect(s.step).toBe("payment");
  });

  it("single use", async () => {
    const f = await family();
    const { token } = await createInvite(
      ctx.db,
      f.workspaceId,
      f.ownerId,
      f.anaId,
    );
    await acceptInvite(ctx.db, await newUser(), token);
    expect(await codeOf(acceptInvite(ctx.db, await newUser(), token))).toBe(
      "invite_invalid",
    );
    expect(await codeOf(previewInvite(ctx.db, token))).toBe("invite_invalid");
  });

  it("two people accepting at once: only one gets in", async () => {
    const f = await family();
    const { token } = await createInvite(
      ctx.db,
      f.workspaceId,
      f.ownerId,
      f.anaId,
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
        .where(and(eq(members.id, f.anaId), isNull(members.deletedAt))),
    );
    expect(linked).toHaveLength(1);
    expect([u1, u2]).toContain(linked[0]?.userId);
  });

  it("rejects an expired invite", async () => {
    const f = await family();
    const { token } = await createInvite(
      ctx.db,
      f.workspaceId,
      f.ownerId,
      f.anaId,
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

  it("the owner can't accept their own invite (already in the household)", async () => {
    const f = await family();
    const { token } = await createInvite(
      ctx.db,
      f.workspaceId,
      f.ownerId,
      f.anaId,
    );
    expect(await codeOf(acceptInvite(ctx.db, f.userId, token))).toBe(
      "already_member",
    );
    expect(await codeOf(previewInvite(ctx.db, token))).toBe("ok");
  });

  it("rejects it if the person got a login some other way", async () => {
    const f = await family();
    const { token } = await createInvite(
      ctx.db,
      f.workspaceId,
      f.ownerId,
      f.anaId,
    );
    await ctx.pool.query("update members set user_id = $1 where id = $2", [
      await newUser(),
      f.anaId,
    ]);
    expect(await codeOf(acceptInvite(ctx.db, await newUser(), token))).toBe(
      "invite_invalid",
    );
  });
});

describe("invite isolation", () => {
  it("having only the hash doesn't read other households' invites or list them all", async () => {
    const a = await family();
    const b = await family();
    await createInvite(ctx.db, a.workspaceId, a.ownerId, a.anaId);
    await createInvite(ctx.db, b.workspaceId, b.ownerId, b.anaId);
    const seenFromB = await withWorkspace(ctx.db, b.workspaceId, (tx) =>
      tx.select().from(invites),
    );
    expect(seenFromB).toHaveLength(1);
    expect(seenFromB[0]?.workspaceId).toBe(b.workspaceId);
    const none = await withUser(ctx.db, a.userId, (tx) =>
      tx.select().from(invites),
    );
    expect(none).toHaveLength(0);
  });

  it("accepting records who accepted and when", async () => {
    const f = await family();
    const u = await newUser();
    const { token } = await createInvite(
      ctx.db,
      f.workspaceId,
      f.ownerId,
      f.anaId,
    );
    await acceptInvite(ctx.db, u, token);
    const [row] = await withWorkspace(ctx.db, f.workspaceId, (tx) =>
      tx.select().from(invites),
    );
    expect(row?.acceptedByUserId).toBe(u);
    expect(row?.acceptedAt).toBeInstanceOf(Date);
  });
});
