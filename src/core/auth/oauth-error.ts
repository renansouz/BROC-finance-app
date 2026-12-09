// account_not_linked: an email + password account already exists.
// No auto-linking, since sign-up emails aren't verified.
export type OauthErrorKey = "notLinked" | "failed";

export function oauthErrorKey(
  code: string | string[] | undefined,
): OauthErrorKey | null {
  const value = Array.isArray(code) ? code[0] : code;
  if (!value) return null;
  return value === "account_not_linked" ? "notLinked" : "failed";
}
