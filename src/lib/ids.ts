import { v7 as uuidv7 } from "uuid";

// Row id: app-generated UUID v7 (time ordered).
export function newId(): string {
  return uuidv7();
}
