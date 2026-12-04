import Image from "next/image";

// Poses do BROC (public/broc, fora do Git até a A-02, direitos das imagens).
// Medida real de cada recorte: a altura declarada precisa bater com a da imagem,
// senão o navegador redimensiona e a página pula ao carregar.
// Mapa de uso (S-61): acenando = boas-vindas, feliz = início vazio, pensando =
// carregando, apontando-direita = dica, dando-joia = salvo, contente = saldo
// positivo, celebrando = conquista, aliviado = fatura paga, medo = falha do sistema
// (nunca para julgar um gasto).
export const POSES = {
  acenando: [434, 512],
  aliviado: [439, 512],
  "apontando-direita": [432, 512],
  celebrando: [433, 512],
  "com-celular": [426, 512],
  contente: [435, 512],
  "dando-joia": [433, 512],
  feliz: [447, 512],
  medo: [437, 512],
  "olhando-de-costas": [404, 512],
  padrao: [451, 512],
  pensando: [447, 512],
  surpreso: [435, 512],
} as const satisfies Record<string, readonly [number, number]>;

export type MascotPose = keyof typeof POSES;

type Props = {
  pose: MascotPose;
  size: number;
  priority?: boolean;
  className?: string;
  // Altura que acompanha a tela (ex.: "h-[min(28dvh,240px)]"). A largura vira auto.
  fluid?: string;
};

// size é a largura em px; a altura sai da proporção da pose.
// O CSS fixa as duas dimensões: sem isso, o height:auto do Tailwind recalcula a
// altura com casas decimais e ela nunca bate com a declarada.
// Decorativo: o texto da tela já diz tudo, então alt vazio.
export function Mascot({
  pose,
  size,
  priority = false,
  className = "",
  fluid,
}: Props) {
  const [w, h] = POSES[pose];
  const height = Math.round((size * h) / w);
  return (
    <Image
      src={`/broc/${pose}.webp`}
      alt=""
      width={size}
      height={height}
      priority={priority}
      style={fluid ? undefined : { width: size, height }}
      className={`shrink-0 select-none object-contain ${fluid ? `${fluid} w-auto` : ""} ${className}`}
      draggable={false}
    />
  );
}
