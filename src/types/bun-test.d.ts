declare module 'bun:test' {
  export const describe: (name: string, fn: () => void) => void;
  export const it: (name: string, fn: () => void) => void;
  export const expect: (v: unknown) => { toBe: (e: unknown) => void };
  export const afterEach: (fn: () => void) => void;
  export const mock: { module: (name: string, factory: () => unknown) => void };
}
