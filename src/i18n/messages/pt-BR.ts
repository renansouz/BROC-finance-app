// Todo texto que o usuário lê mora aqui, não nos componentes (S-70).
// Antes de mudar: ler escrita-humana.md. Voz: amigo esperto, calmo, frases curtas.
export const ptBR = {
  common: {
    homeLink: "BROC, página inicial",
    signOut: "Sair",
    showPassword: "Mostrar",
    hidePassword: "Ocultar",
    soon: "Em breve.",
  },
  errors: {
    "name.required": "Diga como quer ser chamado.",
    "name.tooLong": "Use até 60 caracteres.",
    "email.invalid": "Escreva um e-mail válido.",
    "email.taken": "Já existe uma conta com esse e-mail. Tente entrar.",
    "password.required": "Digite a sua senha.",
    "password.tooShort": "A senha precisa ter pelo menos 10 caracteres.",
    "password.tooLong": "A senha pode ter no máximo 128 caracteres.",
    "kind.required": "Escolha uma das opções.",
    "family.required": "Dê um nome para a família.",
    "family.tooLong": "Use até 80 caracteres.",
    "auth.invalid": "E-mail ou senha não conferem.",
    "auth.tooMany":
      "Muitas tentativas seguidas. Espere um minuto e tente de novo.",
    system: "Algo deu errado do nosso lado. Tente de novo em instantes.",
  },
  home: {
    titleLine1: "Seu dinheiro,",
    titleLine2: "em ordem.",
    lead: "Anote cada gasto em segundos. No fim do mês, o BROC mostra para onde foi cada real e quem deve quanto a quem.",
    signUp: "Criar conta",
    signIn: "Já tenho conta",
  },
  signIn: {
    metaTitle: "Entrar | BROC.",
    title: "Que bom te ver.",
    email: "E-mail",
    password: "Senha",
    submit: "Entrar",
    noAccount: "Ainda não tem conta?",
    signUpLink: "Criar conta",
  },
  signUp: {
    metaTitle: "Criar conta | BROC.",
    title: "Criar conta",
    subtitle: "Leva menos de um minuto.",
    name: "Como você quer ser chamado?",
    email: "E-mail",
    password: "Senha",
    passwordHint: "Pelo menos 10 caracteres. Uma frase curta funciona bem.",
    submit: "Criar conta",
    hasAccount: "Já tem conta?",
    signInLink: "Entrar",
  },
  start: {
    metaTitle: "Começar | BROC.",
    greeting: "Oi, {name}.",
    kindTitle: "Como você vai usar o BROC?",
    kindLegend: "Uso do BROC",
    individualLabel: "Sozinho",
    individualHint: "Só os seus gastos, organizados por categoria e por mês.",
    familyLabel: "Em casal ou família",
    familyHint:
      "Os gastos de quem mora junto. No fim do mês, o BROC mostra quem deve quanto a quem.",
    next: "Continuar",
    familyTitle: "Qual o nome da família?",
    familyName: "Nome da família",
    familyPlaceholder: "Ex.: Família Silva",
    familyHintText:
      "Quem você convidar vai ver esse nome. Dá para mudar depois.",
    back: "Voltar",
    submitIndividual: "Começar",
    submitFamily: "Criar família",
  },
  app: {
    metaTitle: "Início | BROC.",
    hello: "Oi, {name}.",
    loading: "Abrindo os seus gastos…",
    emptyTitle: "Nenhum gasto anotado ainda.",
    emptyFamily:
      "Quando você lançar o primeiro, ele aparece aqui. No fim do mês, o BROC soma por categoria, por pessoa e mostra quem deve quanto a quem.",
    emptyIndividual:
      "Quando você lançar o primeiro, ele aparece aqui. No fim do mês, o BROC soma tudo por categoria.",
    addExpense: "Lançar gasto",
  },
} as const;

type Widen<T> = { [K in keyof T]: T[K] extends string ? string : Widen<T[K]> };
export type Messages = Widen<typeof ptBR>;
export type ErrorCode = keyof Messages["errors"];
