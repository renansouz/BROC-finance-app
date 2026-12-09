import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button } from "@/ui/button";
import { Field } from "@/ui/field";
import { FormMessage } from "@/ui/form-message";
import { Mascot } from "@/ui/mascot";

// React serializes some attributes in camelCase, so asserts ignore case.
const html = (el: React.ReactElement) => renderToStaticMarkup(el).toLowerCase();

describe("Button", () => {
  it("has a 48 px or bigger touch target", () => {
    expect(html(<Button>Entrar</Button>)).toContain("min-h-12");
  });

  it("loading: disables and tells the screen reader", () => {
    const out = html(<Button pending>Entrar</Button>);
    expect(out).toContain("disabled");
    expect(out).toContain('aria-busy="true"');
  });

  it("is type=submit by default only when asked", () => {
    expect(html(<Button type="submit">Ok</Button>)).toContain('type="submit"');
    expect(html(<Button>Ok</Button>)).toContain('type="button"');
  });
});

describe("Field", () => {
  it("links label and input", () => {
    const out = html(<Field name="email" label="E-mail" type="email" />);
    expect(out).toContain('for="email"');
    expect(out).toContain('id="email"');
  });

  it("with an error: aria-invalid and the message linked by aria-describedby", () => {
    const out = html(
      <Field name="email" label="E-mail" error="Escreva um e-mail válido." />,
    );
    expect(out).toContain('aria-invalid="true"');
    expect(out).toContain('aria-describedby="email-erro"');
    expect(out).toContain('id="email-erro"');
    expect(out).toContain("escreva um e-mail válido.");
  });

  it("without an error: shows the hint and isn't invalid", () => {
    const out = html(
      <Field name="password" label="Senha" hint="Pelo menos 10 caracteres." />,
    );
    expect(out).not.toContain('aria-invalid="');
    expect(out).toContain('aria-describedby="password-dica"');
  });
});

describe("FormMessage", () => {
  it("renders nothing without a message", () => {
    expect(html(<FormMessage />)).toBe("");
  });

  it("uses role=alert so it's read right away", () => {
    expect(html(<FormMessage>Falhou.</FormMessage>)).toContain('role="alert"');
  });
});

describe("Mascot", () => {
  it("height follows the pose's real ratio (no distortion, no jump)", () => {
    const out = html(<Mascot pose="default" size={120} />);
    expect(out).toContain('width="120"');
    expect(out).toContain('height="136"');
    expect(out).not.toContain("h-auto");
  });

  it("is decorative (empty alt) and points to the pose", () => {
    const out = html(<Mascot pose="waving" size={120} />);
    expect(out).toContain('alt=""');
    expect(out).toContain("waving.webp");
  });
});
