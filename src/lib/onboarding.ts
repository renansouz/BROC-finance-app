// Endereço de cada passo do começo. Fica separado para o app, o começo e os testes
// usarem a mesma regra.
export type Step = "kind" | "people" | "payment" | "done";

export function stepPath(step: Step): string {
  switch (step) {
    case "kind":
      return "/comecar";
    case "people":
      return "/comecar/pessoas";
    case "payment":
      return "/comecar/pagamento";
    case "done":
      return "/app";
  }
}
