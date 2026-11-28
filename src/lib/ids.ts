import { v7 as uuidv7 } from "uuid";

// Identificador de linha: UUID v7 gerado na aplicação (ordenável por tempo).
export function newId(): string {
  return uuidv7();
}
