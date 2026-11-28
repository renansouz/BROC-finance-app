import { describe, expect, it } from "vitest";
import { type Db, withWorkspace } from "@/db/with-workspace";

const fakeDb = {} as unknown as Db;

describe("withWorkspace", () => {
  it("recusa id que não é UUID antes de tocar no banco", async () => {
    await expect(
      withWorkspace(fakeDb, "nao-e-uuid", async () => 1),
    ).rejects.toThrow(RangeError);
  });

  it("recusa texto com tentativa de injeção", async () => {
    await expect(
      withWorkspace(
        fakeDb,
        "00000000-0000-0000-0000-000000000000'; drop table x; --",
        async () => 1,
      ),
    ).rejects.toThrow(RangeError);
  });
});
