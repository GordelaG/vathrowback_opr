/// <reference types="vite/client" />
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
