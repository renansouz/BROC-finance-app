import { describe, expect, it, vi } from "vitest";
import { sendMail } from "@/lib/mail";

const cfg = { apiKey: "re_test", from: "BROC <oi@exemplo.com>" };

describe("sendMail", () => {
  it("manda para a Resend com a chave no cabeçalho e o corpo certo", async () => {
    const fetcher = vi.fn(async () => new Response("{}", { status: 200 }));
    await sendMail(
      cfg,
      { to: "a@b.com", subject: "Oi", text: "texto" },
      fetcher as unknown as typeof fetch,
    );
    const [url, init] = fetcher.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init.headers as Record<string, string>).authorization).toBe(
      "Bearer re_test",
    );
    expect(JSON.parse(init.body as string)).toEqual({
      from: cfg.from,
      to: ["a@b.com"],
      subject: "Oi",
      text: "texto",
    });
  });

  it("falha alto quando o provedor recusa, sem vazar a chave", async () => {
    const fetcher = vi.fn(async () => new Response("no", { status: 403 }));
    await expect(
      sendMail(
        cfg,
        { to: "a@b.com", subject: "Oi", text: "t" },
        fetcher as unknown as typeof fetch,
      ),
    ).rejects.toThrow(/403/);
    await sendMail(
      cfg,
      { to: "a@b.com", subject: "x", text: "t" },
      (async () => new Response("{}")) as unknown as typeof fetch,
    );
    try {
      await sendMail(
        cfg,
        { to: "a@b.com", subject: "x", text: "t" },
        (async () =>
          new Response("no", { status: 500 })) as unknown as typeof fetch,
      );
    } catch (e) {
      expect(String(e)).not.toContain("re_test");
    }
  });
});
