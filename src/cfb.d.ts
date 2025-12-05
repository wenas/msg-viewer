declare module 'cfb' {
  export interface CFBEntry {
    name: string;
    type: number;
    content?: Uint8Array;
    size: number;
  }

  export interface CFBFile {
    FileIndex: CFBEntry[];
    FullPaths: string[];
  }

  export interface ReadOptions {
    type?: 'array' | 'base64' | 'binary' | 'buffer' | 'file';
  }

  export function read(data: ArrayBuffer | Uint8Array | string, options?: ReadOptions): CFBFile;
  export function find(cfb: CFBFile, path: string): CFBEntry | null;
}
