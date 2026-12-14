import type { Context, Hono } from 'hono';
import type { output, ZodType } from 'zod';
import type { AppEnv } from '../common/types.ts';
import { readJson, readParams, readQuery } from '../common/validation.ts';
import { requirePermission } from '../permissions/authorize.middleware.ts';
import type { Permission } from '../permissions/permissions.ts';

type BusinessMethod = 'GET' | 'POST' | 'PATCH';
type BusinessSchemas = { params?: ZodType; query?: ZodType; body?: ZodType };
type RouteMetadata = {
  method: BusinessMethod;
  path: string;
  permission: Permission;
  schemas: BusinessSchemas;
};
export type BusinessOperation = RouteMetadata & { key: string };

const routesByModule = new WeakMap<Hono<AppEnv>, RouteMetadata[]>();

/** Publish the existing route contract to the assistant along with its HTTP handler. */
type BusinessInput<Schema extends BusinessSchemas> = {
  [Part in keyof Schema]: Schema[Part] extends ZodType ? output<Schema[Part]> : never;
};

export function businessRoute<Schema extends BusinessSchemas>(
  router: Hono<AppEnv>,
  method: BusinessMethod,
  path: string,
  permission: Permission,
  schemas: Schema,
  handler: (context: Context<AppEnv>, input: BusinessInput<Schema>) => Response | Promise<Response>,
) {
  const entries = routesByModule.get(router) ?? [];
  entries.push({ method, path, permission, schemas });
  routesByModule.set(router, entries);
  router.on(method, path, requirePermission(permission), async context => {
    const input = {
      ...(schemas.params && { params: readParams(context, schemas.params) }),
      ...(schemas.query && { query: readQuery(context, schemas.query) }),
      ...(schemas.body && { body: await readJson(context, schemas.body) }),
    };
    return handler(context, input as BusinessInput<Schema>);
  });
}

export function mountBusinessModule(
  api: Hono<AppEnv>,
  base: string,
  router: Hono<AppEnv>,
  operations: Map<string, BusinessOperation>,
) {
  api.route(base, router);
  for (const entry of routesByModule.get(router) ?? []) {
    const path = entry.path === '/' ? base : base + entry.path;
    const key = `${entry.method} ${path}`;
    operations.set(key, { ...entry, key, path });
  }
}
