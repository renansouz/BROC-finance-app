import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { invites, members, workspaces } from "@/core/db/schema";
import type { Db, Tx } from "@/core/db/with-workspace";
import { withActor } from "@/core/db/with-workspace";
import { newId } from "@/lib/ids";

// Single-use link, 7-day expiry, only the hash in the DB.
// Every bad-link case returns the same code.

export type InviteErrorCode =
  | "member_not_found"
  | "member_has_login"
  | "forbidden"
  | "already_member"
  | "invite_invalid";

export class InviteError extends Error {
  constructor(readonly code: InviteErrorCode) {
    super(code);
    this.name = "InviteError";
  }
}

const TTL_DAYS = 7;
// 32 bytes in base64url = 43 chars
const TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/;

const hashOf = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export async function createInvite(
  db: Db,
  workspaceId: string,
  actorMemberId: string,
  memberId: string,
): Promise<{ token: string; expiresAt: Date }> {
  return withActor(db, { workspaceId, memberId: actorMemberId }, async (tx) => {
    const [actor] = await tx
      .select({ userId: members.userId })
      .from(members)
      .where(and(eq(members.id, actorMemberId), isNull(members.deletedAt)));
    if (!actor?.userId) throw new InviteError("forbidden");

    const [target] = await tx
      .select({ userId: members.userId })
      .from(members)
      .where(and(eq(members.id, memberId), isNull(members.deletedAt)));
    if (!target) throw new InviteError("member_not_found");
    if (target.userId) throw new InviteError("member_has_login");

    // A new invite cancels the open one for the same person.
    await tx
      .update(invites)
      .set({ expiresAt: sql`now()` })
      .where(
        and(
          eq(invites.memberId, memberId),
          isNull(invites.acceptedAt),
          gt(invites.expiresAt, sql`now()`),
        ),
      );

    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + TTL_DAYS * 86_400_000);
    await tx.insert(invites).values({
      id: newId(),
      workspaceId,
      tokenHash: hashOf(token),
      createdByMemberId: actorMemberId,
      memberId,
      expiresAt,
    });
    return { token, expiresAt };
  });
}

// The invitee has no household yet. The invites_token_lookup policy lets the hash find it.
async function withInviteHash<T>(
  db: Db,
  hash: string,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`set local role broc_app`);
    await tx.execute(sql`select set_config('app.invite_hash', ${hash}, true)`);
    return fn(tx);
  });
}

async function enterInviteHouse(tx: Tx, hash: string) {
  const [invite] = await tx
    .select({
      id: invites.id,
      workspaceId: invites.workspaceId,
      memberId: invites.memberId,
      createdByMemberId: invites.createdByMemberId,
    })
    .from(invites)
    .where(
      and(
        eq(invites.tokenHash, hash),
        isNull(invites.acceptedAt),
        gt(invites.expiresAt, sql`now()`),
      ),
    );
  if (!invite) throw new InviteError("invite_invalid");
  await tx.execute(
    sql`select set_config('app.workspace_id', ${invite.workspaceId}, true)`,
  );
  return invite;
}

export async function previewInvite(
  db: Db,
  token: string,
): Promise<{ houseName: string; personName: string; inviterName: string }> {
  if (!TOKEN_SHAPE.test(token)) throw new InviteError("invite_invalid");
  const hash = hashOf(token);
  return withInviteHash(db, hash, async (tx) => {
    const invite = await enterInviteHouse(tx, hash);
    const [person] = await tx
      .select({ name: members.displayName, userId: members.userId })
      .from(members)
      .where(and(eq(members.id, invite.memberId), isNull(members.deletedAt)));
    if (!person || person.userId) throw new InviteError("invite_invalid");
    const [inviter] = await tx
      .select({ name: members.displayName })
      .from(members)
      .where(eq(members.id, invite.createdByMemberId));
    const [house] = await tx
      .select({ name: workspaces.name })
      .from(workspaces)
      .where(eq(workspaces.id, invite.workspaceId));
    return {
      houseName: house?.name ?? "",
      personName: person.name,
      inviterName: inviter?.name ?? "",
    };
  });
}

export async function acceptInvite(
  db: Db,
  userId: string,
  token: string,
): Promise<{ workspaceId: string; memberId: string }> {
  if (!TOKEN_SHAPE.test(token)) throw new InviteError("invite_invalid");
  const hash = hashOf(token);
  return withInviteHash(db, hash, async (tx) => {
    const found = await enterInviteHouse(tx, hash);

    // Row lock: of two concurrent accepts, only one wins.
    const [invite] = await tx
      .select({ id: invites.id })
      .from(invites)
      .where(
        and(
          eq(invites.id, found.id),
          isNull(invites.acceptedAt),
          gt(invites.expiresAt, sql`now()`),
        ),
      )
      .for("update");
    if (!invite) throw new InviteError("invite_invalid");

    const [already] = await tx
      .select({ id: members.id })
      .from(members)
      .where(and(eq(members.userId, userId), isNull(members.deletedAt)));
    if (already) throw new InviteError("already_member");

    const linked = await tx
      .update(members)
      .set({ userId })
      .where(
        and(
          eq(members.id, found.memberId),
          isNull(members.userId),
          isNull(members.deletedAt),
        ),
      )
      .returning({ id: members.id });
    if (linked.length === 0) throw new InviteError("invite_invalid");

    await tx
      .update(invites)
      .set({ acceptedAt: sql`now()`, acceptedByUserId: userId })
      .where(eq(invites.id, invite.id));

    return { workspaceId: found.workspaceId, memberId: found.memberId };
  });
}

export async function listOpenInvites(tx: Tx): Promise<string[]> {
  const rows = await tx
    .selectDistinct({ memberId: invites.memberId })
    .from(invites)
    .where(and(isNull(invites.acceptedAt), gt(invites.expiresAt, sql`now()`)));
  return rows.map((r) => r.memberId);
}

export async function revokeInvite(
  db: Db,
  workspaceId: string,
  actorMemberId: string,
  memberId: string,
): Promise<void> {
  await withActor(db, { workspaceId, memberId: actorMemberId }, async (tx) => {
    const [actor] = await tx
      .select({ userId: members.userId })
      .from(members)
      .where(and(eq(members.id, actorMemberId), isNull(members.deletedAt)));
    if (!actor?.userId) throw new InviteError("forbidden");
    await tx
      .update(invites)
      .set({ expiresAt: sql`now()` })
      .where(
        and(
          eq(invites.memberId, memberId),
          isNull(invites.acceptedAt),
          gt(invites.expiresAt, sql`now()`),
        ),
      );
  });
}
