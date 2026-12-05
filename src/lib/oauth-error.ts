// O login social volta para /entrar?error=<código> quando algo dá errado.
// "account_not_linked": já existe uma conta com este e-mail criada com senha.
// Não ligamos as duas sozinhas: o e-mail do cadastro por senha não é verificado, e quem
// o digitou primeiro poderia ficar com acesso à conta de outra pessoa.
export type OauthErrorKey = "notLinked" | "failed";

export function oauthErrorKey(
  code: string | string[] | undefined,
): OauthErrorKey | null {
  const value = Array.isArray(code) ? code[0] : code;
  if (!value) return null;
  return value === "account_not_linked" ? "notLinked" : "failed";
}
