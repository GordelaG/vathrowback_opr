/// <reference types="vite/client" />
// Flux UI's exported types reference Luxon.
declare module 'luxon' {
  export class DateTime {
    static fromISO(text: string): DateTime;
    toISO(): string | null;
    [key: string]: unknown;
  }
  export class Duration {
    [key: string]: unknown;
  }
}
