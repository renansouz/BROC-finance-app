# Regras financeiras do BROC.

Fonte única das regras de dinheiro, datas e fronteiras do produto. Cada regra tem pelo menos um teste automatizado antes de ser implementada. Origem: Plano Mestre e Handoff v1.0 (25/11/2026), com as revisões de 27 e 28/11/2026 indicadas em cada regra.

Atualizado em 2026-11-28.

## Valores, moeda e datas

- FR-01 Valores: inteiros na menor unidade da moeda (centavos no real). No banco, bigint. Em TypeScript, número inteiro seguro (revisão S-27: o Drizzle devolve number e o teto de 9.007.199.254.740.991 na menor unidade basta; no real são R$ 90.071.992.547.409,91). Float nunca. A entrada do usuário ("245,90") é convertida na borda por parseMoneyInput.
- FR-02 Moeda: o v1 opera só em BRL, mas todo valor carrega o código ISO 4217 e as casas decimais vêm da moeda (BRL 2, JPY 0, KWD 3). Conversão entre moedas fica fora do v1 (revisão S-29).
- FR-03 Quatro datas: purchase_date (compra), competence_month (competência), due_date (vencimento), settled_date (liquidação). A competência deriva da data da compra e só muda por ação explícita do usuário.
- FR-04 Fuso: o padrão é America/Sao_Paulo, definido no workspace e passado como parâmetro às funções de data. Datas de calendário em date (AAAA-MM-DD), instantes em timestamptz (UTC).

## As duas visões

- FR-05 Consumo (visão padrão): agrupa por mês da compra. R$ 1.200 em seis vezes conta R$ 1.200 no mês da compra.
- FR-06 Caixa (segunda aba): agrupa por vencimento e liquidação. Mostra o que sai de fato em cada mês.
- FR-07 Compromissos: parcelas futuras nunca entram em consumo. Aparecem só em Compromissos e na visão caixa.

## Cartão, fatura e parcelas

- FR-08 Fatura: cada cartão de crédito tem closing_day e due_day. Compra depois do fechamento entra na próxima fatura. O consumo continua no mês da compra.
- FR-09 Pagamento de fatura: é transferência da conta pagadora para o passivo do cartão. Nunca é despesa de consumo.
- FR-10 Pagamento parcial: o saldo restante rola para a fatura seguinte. Juros do rotativo, quando lançados, são encargos (FR-12).
- FR-11 Parcelamento: gera uma compra (despesa total) e N parcelas (compromissos). Cada parcela herda cartão, categoria e dono da compra.
- FR-12 Encargos: juros, anuidade, IOF e multas são despesas do tipo fee, na categoria "Encargos financeiros", e entram em consumo no mês em que ocorrem.
- FR-13 Centavos das parcelas: o total é dividido em centavos inteiros e o resto vai para as primeiras parcelas, um centavo por vez (R$ 100,00 em 3x = 33,34 + 33,33 + 33,33). O usuário pode editar. A soma das parcelas é sempre igual ao total.
- FR-14 Cancelamento ou estorno: movimentação do tipo refund ligada à original (reverses_id). Em compra parcelada, as parcelas futuras ainda não pagas são canceladas junto.
- FR-15 Cashback: receita do tipo cashback. Não reduz o consumo original.

## Transferências, benefícios e fronteiras

- FR-16 Transferência entre contas da casa: par de lançamentos. Nunca é receita nem despesa.
- FR-17 Fronteira da casa: toda conta cujo titular é membro ou portador pertence ao workspace. Pix entre os dois é transferência. Pix para quem está fora da casa é despesa. Pix recebido de fora é receita.
- FR-18 Benefício (VR): conta do tipo benefit com restricted = true. O crédito mensal é receita do tipo benefit_credit, nunca "salário". Só aceita despesas em categorias permitidas (alimentação).
- FR-19 Disponibilidade: "Disponível livre" soma contas não restritas. O saldo de benefício aparece separado como "Disponível no VR". Nunca são somados sem rótulo.
- FR-20 Salário: receita do tipo salary, na conta que a recebe, com recorrência opcional.

## Quem fez, quem pagou, de quem é

Quatro papéis separados em toda movimentação.

- FR-21 Registrado por: o usuário (login) que lançou. Vem da sessão e não é editável.
- FR-22 Realizado por: o portador que fez a operação (performed_by_holder_id).
- FR-23 Instrumento: o meio usado (instrument_id). A conta é derivada do instrumento.
- FR-24 Pertence a: ownership = individual (com owner_member_id) ou shared (toda a casa). Não existe cálculo de dívida entre membros.
- FR-25 Exemplo: compra de R$ 245,90 no supermercado, feita por Renan com o cartão adicional da Sofisa e registrada pela Nicole = registrado por Nicole, realizado por Renan, instrumento "Sofisa adicional", pertence a "compartilhada".
- FR-26 Visibilidade: todos os membros veem todas as movimentações no v1. É regra de produto e fica documentada como limite conhecido.

## Isolamento e integridade

- FR-27 Isolamento: toda tabela de negócio tem workspace_id. O Postgres aplica Row-Level Security como segunda barreira, além do filtro na aplicação.
- FR-28 Exclusão lógica (deleted_at) com histórico de auditoria. Exclusão definitiva só na exclusão da conta ou da casa.
- FR-29 Idempotência: lançamentos de importação, atalho ou Telegram usam chave de idempotência. Repetir o envio não duplica.
- FR-30 Sem saldo negativo implícito: o saldo de uma conta é a soma de lançamentos e nunca é campo editável. Ajuste é um lançamento do tipo adjustment.
- FR-31 Compras historical (criadas pela importação) não entram em consumo, só em caixa e compromissos.

## Casos de teste obrigatórios

FR-13 (resto de centavos, com propriedade fast-check), FR-09, FR-16 e FR-17, FR-18 e FR-19, FR-14 e FR-25. Escritos antes do código.

## Suposições a confirmar

- Compra no dia do fechamento cai na fatura que fecha naquele mês (usada em statementMonth). Confirmar com cartões reais na F3.
- Compra no crédito com cartão adicional: de quem é a fatura quando a conta de crédito é do titular. O modelo cobre, o fluxo precisa de uso real.
- Encargos e juros do rotativo: lançamento manual no v1.
