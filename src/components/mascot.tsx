import Image from "next/image";

// Poses do BROC (public/broc, fora do Git até a A-02, direitos das imagens).
// Mapa de uso (S-61): acenando = boas-vindas, feliz = início vazio, pensando =
// carregando, apontando-direita = dica, dando-joia = salvo, contente = saldo
// positivo, celebrando = conquista, aliviado = fatura paga, medo = falha do sistema
// (nunca para julgar um gasto).
export type MascotPose =
  | "acenando"
  | "aliviado"
  | "apontando-direita"
  | "celebrando"
  | "com-celular"
  | "contente"
  | "dando-joia"
  | "feliz"
  | "medo"
  | "olhando-de-costas"
  | "padrao"
  | "pensando"
  | "surpreso";

type Props = {
  pose: MascotPose;
  size: number;
  priority?: boolean;
  className?: string;
};

// Decorativo: o texto da tela já diz tudo, então alt vazio.
export function Mascot({
  pose,
  size,
  priority = false,
  className = "",
}: Props) {
  return (
    <Image
      src={`/broc/${pose}.webp`}
      alt=""
      width={size}
      height={Math.round(size * 1.18)}
      priority={priority}
      className={`h-auto select-none object-contain ${className}`}
      draggable={false}
    />
  );
}
