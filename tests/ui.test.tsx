import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Mascot } from "@/components/mascot";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";

// O React serializa alguns atributos em camelCase: asserções ignoram maiúsculas.
const html = (el: React.ReactElement) => renderToStaticMarkup(el).toLowerCase();

describe("Button", () => {
  it("tem alvo de toque de 48 px ou mais", () => {
    expect(html(<Button>Entrar</Button>)).toContain("min-h-12");
  });

  it("carregando: desabilita e avisa o leitor de tela", () => {
    const out = html(<Button pending>Entrar</Button>);
    expect(out).toContain("disabled");
    expect(out).toContain('aria-busy="true"');
  });

  it("é type=submit por padrão só quando pedido", () => {
    expect(html(<Button type="submit">Ok</Button>)).toContain('type="submit"');
    expect(html(<Button>Ok</Button>)).toContain('type="button"');
  });
});

describe("Field", () => {
  it("liga rótulo e campo", () => {
    const out = html(<Field name="email" label="E-mail" type="email" />);
    expect(out).toContain('for="email"');
    expect(out).toContain('id="email"');
  });

  it("com erro: aria-invalid e a mensagem ligada por aria-describedby", () => {
    const out = html(
      <Field name="email" label="E-mail" error="Escreva um e-mail válido." />,
    );
    expect(out).toContain('aria-invalid="true"');
    expect(out).toContain('aria-describedby="email-erro"');
    expect(out).toContain('id="email-erro"');
    expect(out).toContain("escreva um e-mail válido.");
  });

  it("sem erro: mostra a dica e não marca inválido", () => {
    const out = html(
      <Field name="password" label="Senha" hint="Pelo menos 10 caracteres." />,
    );
    expect(out).not.toContain('aria-invalid="');
    expect(out).toContain('aria-describedby="password-dica"');
  });
});

describe("FormMessage", () => {
  it("não renderiza nada sem mensagem", () => {
    expect(html(<FormMessage />)).toBe("");
  });

  it("usa role=alert para ser lido na hora", () => {
    expect(html(<FormMessage>Falhou.</FormMessage>)).toContain('role="alert"');
  });
});

describe("Mascot", () => {
  it("a altura segue a proporção real da pose (sem distorcer nem pular)", () => {
    const out = html(<Mascot pose="padrao" size={120} />);
    expect(out).toContain('width="120"');
    expect(out).toContain('height="136"');
    expect(out).not.toContain("h-auto");
  });

  it("é decorativo (alt vazio) e aponta para a pose", () => {
    const out = html(<Mascot pose="acenando" size={120} />);
    expect(out).toContain('alt=""');
    expect(out).toContain("acenando.webp");
  });
});
