/**
 * Users routes. Every route requires authentication and a specific permission —
 * enforced on the server, not by the front-end hiding controls. The services then
 * restrict each Gestor to the users it created.
 */
import { Hono } from 'hono';
import type { AppEnv } from '../common/types.ts';
import { readJson, readParams, readQuery } from '../common/validation.ts';
import { collection, created, ok } from '../common/http.ts';
import { requireAuth } from '../auth/auth.middleware.ts';
import { requirePermission } from '../permissions/authorize.middleware.ts';
import { PERMISSIONS } from '../permissions/permissions.ts';
import { createUserSchema, permissionSetSchema, resetPasswordSchema, updateUserSchema, userIdParamSchema, userListQuerySchema } from './dto.ts';
import { toPublicUser } from './users.mapper.ts';
import {
  activateUser, approveUser, createManagedUser, deactivateUser, findVisibleUser, listVisibleUsersWithAccess,
  rejectUser, replaceUserPermissions, resetUserPassword, updateManagedUser, userAccess,
} from './access.service.ts';

export const usersRoutes = new Hono<AppEnv>();

usersRoutes.use('*', requireAuth);

usersRoutes.get('/', requirePermission(PERMISSIONS.USUARIOS_LER, PERMISSIONS.PERMISSOES_LER), async (c) =>
  collection(c, (await listVisibleUsersWithAccess(c.get('user'), readQuery(c, userListQuerySchema).status))
    .map(({ row, permissoes }) => ({ ...toPublicUser(row), permissoes }))),
);

usersRoutes.post('/', requirePermission(PERMISSIONS.USUARIOS_CRIAR), async (c) => {
  const dto = await readJson(c, createUserSchema);
  return created(c, toPublicUser(await createManagedUser(dto, c.get('user'), c.get('permissions'))));
});

usersRoutes.get('/:id', requirePermission(PERMISSIONS.USUARIOS_LER), async (c) => {
  const { id } = readParams(c, userIdParamSchema);
  return ok(c, toPublicUser(await findVisibleUser(c.get('user'), id)));
});

usersRoutes.patch('/:id', requirePermission(PERMISSIONS.USUARIOS_EDITAR), async (c) => {
  const { id } = readParams(c, userIdParamSchema);
  const dto = await readJson(c, updateUserSchema);
  return ok(c, toPublicUser(await updateManagedUser(id, dto, c.get('user'))));
});

usersRoutes.post('/:id/password-reset', requirePermission(PERMISSIONS.USUARIOS_EDITAR), async (c) => {
  const { id } = readParams(c, userIdParamSchema);
  const dto = await readJson(c, resetPasswordSchema);
  return ok(c, toPublicUser(await resetUserPassword(id, dto.senha, c.get('user'))));
});

usersRoutes.get('/:id/permissions', requirePermission(PERMISSIONS.PERMISSOES_LER), async (c) => {
  const { id } = readParams(c, userIdParamSchema);
  return ok(c, await userAccess(id, c.get('user')));
});

usersRoutes.put('/:id/permissions', requirePermission(PERMISSIONS.PERMISSOES_EDITAR), async (c) => {
  const { id } = readParams(c, userIdParamSchema);
  const dto = await readJson(c, permissionSetSchema);
  return ok(c, await replaceUserPermissions(id, dto.permissoes, c.get('user'), c.get('permissions')));
});

usersRoutes.post('/:id/approve', requirePermission(PERMISSIONS.USUARIOS_APROVAR, PERMISSIONS.PERMISSOES_EDITAR), async (c) => {
  const { id } = readParams(c, userIdParamSchema);
  const dto = await readJson(c, permissionSetSchema);
  return ok(c, toPublicUser(await approveUser(id, dto.permissoes, c.get('user'), c.get('permissions'))));
});

usersRoutes.post('/:id/reject', requirePermission(PERMISSIONS.USUARIOS_REJEITAR), async (c) => {
  const { id } = readParams(c, userIdParamSchema);
  return ok(c, toPublicUser(await rejectUser(id, c.get('user'))));
});

usersRoutes.post('/:id/deactivate', requirePermission(PERMISSIONS.USUARIOS_INATIVAR), async (c) => {
  const { id } = readParams(c, userIdParamSchema);
  return ok(c, toPublicUser(await deactivateUser(id, c.get('user'))));
});

usersRoutes.post('/:id/activate', requirePermission(PERMISSIONS.USUARIOS_ATIVAR), async (c) => {
  const { id } = readParams(c, userIdParamSchema);
  return ok(c, toPublicUser(await activateUser(id, c.get('user'))));
});
