# BROC.

Software de finanças pessoais e em casal, em desenvolvimento. A ideia é importar a planilha que a pessoa já usa, registrar um gasto em segundos e ver o mês inteiro num só lugar, sozinho ou a dois.

## Estado

Só a fundação técnica existe: projeto Next.js, lint, testes, banco local e CI. Nenhuma tela do produto foi implementada.

## Stack

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Biome, Vitest, Zod e PostgreSQL 16 em Docker. Gerenciador de pacotes: pnpm.

## Rodar localmente

Requer Node 24, pnpm e Docker.

```bash
cp .env.example .env
docker compose up -d
pnpm install
pnpm dev
```

O app sobe em http://localhost:3000. Os valores do `.env.example` são fictícios; troque a senha do banco no seu `.env`.

## Verificações

```bash
pnpm check   # lint, typecheck e testes
pnpm build
```

O mesmo conjunto roda no GitHub Actions a cada push na `main`.
