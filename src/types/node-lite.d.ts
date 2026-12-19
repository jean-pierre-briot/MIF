declare module "node:fs" {
  export function readFileSync(path: string): Uint8Array;
  export function readFileSync(path: string, encoding: "utf8"): string;
  export function readdirSync(path: string): string[];
  export function statSync(path: string): { isDirectory(): boolean };
  export function writeFileSync(path: string, data: string | Uint8Array, options?: { flag?: string; mode?: number }): void;
  export function linkSync(existingPath: string, newPath: string): void;
  export function unlinkSync(path: string): void;
  export function renameSync(oldPath: string, newPath: string): void;
  export function existsSync(path: string): boolean;
  export function mkdirSync(path: string, options?: { recursive?: boolean }): string | undefined;
}

declare module "node:path" {
  export function basename(path: string, suffix?: string): string;
  export function dirname(path: string): string;
  export function extname(path: string): string;
  export function join(...paths: string[]): string;
  export function resolve(...paths: string[]): string;
}

declare module "node:http" {
  export function createServer(listener: (request: any, response: any) => void | Promise<void>): {
    listen(port: number, host: string, callback?: () => void): void;
  };
}

declare module "node:child_process" {
  export function spawn(command: string, args?: readonly string[], options?: Record<string, unknown>): {
    unref(): void;
    kill(signal?: string): boolean;
  };
}

declare class Buffer extends Uint8Array {
  static from(value: string | Uint8Array, encoding?: string): Buffer;
  static concat(values: readonly Uint8Array[]): Buffer;
  static byteLength(value: string): number;
  toString(encoding?: string): string;
}

declare const process: {
  readonly argv: string[];
  readonly platform: string;
  readonly execPath: string;
  readonly pid: number;
  cwd(): string;
  exitCode: number;
};

declare module "node:crypto" {
  export function randomUUID(): string;
}

declare module "node:zlib" {
  export function gzipSync(input: Uint8Array): Uint8Array;
  export function gunzipSync(input: Uint8Array): Uint8Array;
}
