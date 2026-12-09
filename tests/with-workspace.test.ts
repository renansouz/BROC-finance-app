import { describe, expect, it } from "vitest";
import { type Db, withWorkspace } from "@/core/db/with-workspace";

const fakeDb = {} as unknown as Db;

describe("withWorkspace", () => {
  it("rejects a non-UUID id before touching the DB", async () => {
    await expect(
      withWorkspace(fakeDb, "nao-e-uuid", async () => 1),
    ).rejects.toThrow(RangeError);
  });

  it("rejects text with an injection attempt", async () => {
    await expect(
      withWorkspace(
        fakeDb,
        "00000000-0000-0000-0000-000000000000'; drop table x; --",
        async () => 1,
      ),
    ).rejects.toThrow(RangeError);
  });
});
