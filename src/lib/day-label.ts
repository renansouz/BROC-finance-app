// Rótulo de um dia da lista: "Hoje", "Ontem" ou "qui., 3 de dez." no idioma da casa.
// As datas são de calendário (AAAA-MM-DD), sem hora: formatar em UTC evita que o
// fuso do servidor mude o dia.
export function dayLabel(
  date: string,
  today: string,
  locale: string,
  words: { today: string; yesterday: string },
): string {
  if (date === today) return words.today;
  const t = new Date(`${today}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() - 1);
  if (date === t.toISOString().slice(0, 10)) return words.yesterday;
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

// Nome do mês para o título ("dezembro").
export function monthName(month: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${month}-01T00:00:00Z`));
}
