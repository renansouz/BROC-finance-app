import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withWorkspace } from "@/core/db/with-workspace";
import {
  addPeople,
  createFirstHouse,
  listPeople,
} from "@/core/households/service";
import {
  acceptInvite,
  createInvite,
  listOpenInvites,
  previewInvite,
  revokeInvite,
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
    name: "Casa",
    displayName: "Leo",
    kind: "family",
  });
  await addPeople(ctx.db, workspaceId, { names: ["Ana"] });
  const people = await withWorkspace(ctx.db, workspaceId, (tx) =>
    listPeople(tx),
  );
  const owner = people.find((p) => p.hasLogin)?.memberId ?? "";
  const ana = people.find((p) => p.displayName === "Ana")?.memberId ?? "";
  const open = () =>
    withWorkspace(ctx.db, workspaceId, (tx) => listOpenInvites(tx));
  return { workspaceId, owner, ana, open };
}
const codeOf = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e) => (e as { code?: string }).code ?? String(e),
  );

describe("revoke invite", () => {
  it("the link stops working and the person leaves the open invites list", async () => {
    const f = await family();
    const { token } = await createInvite(ctx.db, f.workspaceId, f.owner, f.ana);
    expect(await f.open()).toEqual([f.ana]);
    const other = newId();
    await addAuthUser(ctx.db, other);
    await revokeInvite(ctx.db, f.workspaceId, f.owner, f.ana);
    expect(await codeOf(previewInvite(ctx.db, token))).toBe("invite_invalid");
    expect(await codeOf(acceptInvite(ctx.db, other, token))).toBe(
      "invite_invalid",
    );
    expect(await f.open()).toEqual([]);
  });

  it("revoking without an open invite doesn't fail", async () => {
    const f = await family();
    await revokeInvite(ctx.db, f.workspaceId, f.owner, f.ana);
    expect(await f.open()).toEqual([]);
  });

  it("only someone with a login in the household can revoke", async () => {
    const f = await family();
    await createInvite(ctx.db, f.workspaceId, f.owner, f.ana);
    expect(
      await codeOf(revokeInvite(ctx.db, f.workspaceId, f.ana, f.ana)),
    ).toBe("forbidden");
    expect(await f.open()).toEqual([f.ana]);
  });

  it("can't revoke another household's invite", async () => {
    const a = await family();
    const b = await family();
    const { token } = await createInvite(ctx.db, a.workspaceId, a.owner, a.ana);
    await revokeInvite(ctx.db, b.workspaceId, b.owner, a.ana);
    await expect(previewInvite(ctx.db, token)).resolves.toMatchObject({
      personName: "Ana",
    });
  });
});
