declare module 'sql.js' {
  export interface BindParams {
    [key: string]: number | string | Uint8Array | null;
  }
  export type SqlValue = number | string | Uint8Array | null;
  export interface Statement {
    bind(values?: BindParams | SqlValue[]): boolean;
    step(): boolean;
    getAsObject(params?: BindParams | SqlValue[]): Record<string, SqlValue>;
    free(): boolean;
  }
  export interface Database {
    run(sql: string, params?: BindParams | SqlValue[]): Database;
    prepare(sql: string, params?: BindParams | SqlValue[]): Statement;
    export(): Uint8Array;
    close(): void;
  }
  export interface SqlJsStatic {
    Database: new (data?: ArrayLike<number> | Buffer | null) => Database;
  }
  export default function initSqlJs(config?: {
    locateFile?: (file: string, prefix?: string) => string;
  }): Promise<SqlJsStatic>;
}
