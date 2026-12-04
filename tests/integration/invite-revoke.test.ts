import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withWorkspace } from "@/db/with-workspace";
import {
  addPeople,
  createFirstHouse,
  listPeople,
} from "@/domain/households/service";
import {
  acceptInvite,
  createInvite,
  listOpenInvites,
  previewInvite,
  revokeInvite,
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

// G3-03: cancelar um link de convite que ainda está aberto.
async function family() {
  const userId = newId();
  await addAuthUser(ctx.db, userId);
  const { workspaceId } = await createFirstHouse(ctx.db, userId, {
    name: "Casa",
    displayName: "Renan",
    kind: "family",
  });
  await addPeople(ctx.db, workspaceId, { names: ["Nicole"] });
  const people = await withWorkspace(ctx.db, workspaceId, (tx) =>
    listPeople(tx),
  );
  const owner = people.find((p) => p.hasLogin)?.memberId ?? "";
  const nicole = people.find((p) => p.displayName === "Nicole")?.memberId ?? "";
  const open = () =>
    withWorkspace(ctx.db, workspaceId, (tx) => listOpenInvites(tx));
  return { workspaceId, owner, nicole, open };
}
const codeOf = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e) => (e as { code?: string }).code ?? String(e),
  );

describe("revogar convite (G3-03)", () => {
  it("o link deixa de valer e a pessoa some da lista de convites abertos", async () => {
    const f = await family();
    const { token } = await createInvite(
      ctx.db,
      f.workspaceId,
      f.owner,
      f.nicole,
    );
    expect(await f.open()).toEqual([f.nicole]);
    const other = newId();
    await addAuthUser(ctx.db, other);
    await revokeInvite(ctx.db, f.workspaceId, f.owner, f.nicole);
    expect(await codeOf(previewInvite(ctx.db, token))).toBe("invite_invalid");
    expect(await codeOf(acceptInvite(ctx.db, other, token))).toBe(
      "invite_invalid",
    );
    expect(await f.open()).toEqual([]);
  });

  it("revogar sem convite aberto não dá erro", async () => {
    const f = await family();
    await revokeInvite(ctx.db, f.workspaceId, f.owner, f.nicole);
    expect(await f.open()).toEqual([]);
  });

  it("só quem já tem login na casa revoga", async () => {
    const f = await family();
    await createInvite(ctx.db, f.workspaceId, f.owner, f.nicole);
    expect(
      await codeOf(revokeInvite(ctx.db, f.workspaceId, f.nicole, f.nicole)),
    ).toBe("forbidden");
    expect(await f.open()).toEqual([f.nicole]);
  });

  it("não revoga convite de outra casa", async () => {
    const a = await family();
    const b = await family();
    const { token } = await createInvite(
      ctx.db,
      a.workspaceId,
      a.owner,
      a.nicole,
    );
    await revokeInvite(ctx.db, b.workspaceId, b.owner, a.nicole);
    await expect(previewInvite(ctx.db, token)).resolves.toMatchObject({
      personName: "Nicole",
    });
  });
});
