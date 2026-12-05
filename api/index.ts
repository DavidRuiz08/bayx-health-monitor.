import postgres, { type Sql } from 'postgres';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { DatabaseConfigurationError, handleApiRequest } from '../server/apiHandler.js';

type SqlValue = string | number | boolean | Date | Uint8Array | null;
type VercelRequest = IncomingMessage & { body?: unknown };

let sqlClient: Sql | undefined;

const getDatabase = () => {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    return {
      prepare() {
        throw new DatabaseConfigurationError('DATABASE_URL no está configurado.');
      },
    };
  }
  sqlClient ??= postgres(connectionString, {
    max: 1,
    prepare: false,
    ssl: 'require',
    connect_timeout: 10,
  });

  return {
    prepare(query: string) {
      let parameterIndex = 0;
      const statement = query.replace(/\?/g, () => `$${++parameterIndex}`);
      let values: SqlValue[] = [];

      const execute = () => sqlClient!.unsafe(statement, values);
      return {
        bind(...parameters: SqlValue[]) {
          values = parameters;
          return this;
        },
        async first<T>() {
          const rows = await execute();
          return (rows[0] as T | undefined) ?? null;
        },
        async all<T>() {
          const rows = await execute();
          return { results: rows.map((row) => row as unknown as T) };
        },
        async run() {
          const rows = await execute();
          return { meta: { last_row_id: Number(rows[0]?.id ?? 0) } };
        },
      };
    },
  };
};

const toRequest = (req: VercelRequest) => {
  const host = req.headers.host ?? 'localhost';
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (typeof value === 'string') headers.set(name, value);
    else if (Array.isArray(value)) headers.set(name, value.join(', '));
  }

  const method = req.method ?? 'GET';
  const url = new URL(req.url ?? '/', `https://${host}`);
  const routedPath = url.searchParams.get('path');
  if (routedPath !== null) {
    url.pathname = routedPath ? `/api/${routedPath}` : '/api';
    url.searchParams.delete('path');
  }
  const rawBody = req.body;
  const body =
    rawBody === undefined
      ? undefined
      : typeof rawBody === 'string'
        ? rawBody
        : Buffer.isBuffer(rawBody)
          ? rawBody.toString()
          : JSON.stringify(rawBody);

  return new Request(url, {
    method,
    headers,
    ...(body !== undefined && method !== 'GET' && method !== 'HEAD' ? { body } : {}),
  });
};

export default async function handler(req: VercelRequest, res: ServerResponse) {
  try {
    const response = await handleApiRequest({
      request: toRequest(req),
      env: {
        DB: getDatabase(),
        APP_PASSWORD: process.env.APP_PASSWORD,
        SESSION_SECRET: process.env.SESSION_SECRET,
        DEVICE_TOKEN: process.env.DEVICE_TOKEN,
      },
    });

    response.headers.forEach((value, name) => res.setHeader(name, value));
    res.statusCode = response.status;
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error('Vercel API request failed:', error);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Error interno procesando la solicitud.' }));
  }
}
