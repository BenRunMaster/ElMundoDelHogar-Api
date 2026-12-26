import { accountEmail } from '../../../utils/panel-email';
import { getOwner, setOwner, withOwnerLock } from '../../../utils/panel-owner';
import { createHash, randomBytes } from 'node:crypto';
import type { Core } from '@strapi/strapi';

const USER_UID = 'plugin::users-permissions.user';
const ROLE_UID = 'plugin::users-permissions.role';
const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 100;
const ROLE_TYPES = ['panel-admin', 'panel-editor'] as const;
const MODULES = [
  'productos',
  'categorias',
  'marcas',
  'promociones',
  'banners',
  'sucursales',
  'informacionNegocio',
  'usuarios',
] as const;

type RoleType = (typeof ROLE_TYPES)[number];
type ModulePermission = (typeof MODULES)[number];
type PermissionMap = Record<ModulePermission, boolean>;
type UserRecord = {
  id: number;
  documentId: string;
  username: string;
  nombreCompleto?: string | null;
  email: string;
  blocked: boolean;
  confirmed: boolean;
  invitationHash?: string | null;
  ultimoAcceso?: string | Date | null;
  permisos?: Partial<PermissionMap> | null;
  role?: { id?: number; name: string; type: RoleType } | null;
};
type AdminUsersContext = {
  params: Record<string, string>;
  query: Record<string, unknown>;
  state: { user?: { id: number; role?: { type?: string } } };
  request: { body?: unknown };
  body?: unknown;
  created(data: unknown): unknown;
  badRequest(message: string): unknown;
  forbidden(message: string): unknown;
  notFound(message: string): unknown;
};

const emptyPermissions = (): PermissionMap => Object.fromEntries(
  MODULES.map((module) => [module, false]),
) as PermissionMap;

function parsePermissions(value: unknown, role: RoleType): PermissionMap {
  const result = emptyPermissions();
  if (value === undefined || value === null) return result;
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('permisos debe ser un objeto de permisos por módulo.');
  }

  for (const [key, allowed] of Object.entries(value)) {
    if (!(MODULES as readonly string[]).includes(key)) {
      throw new Error(`El módulo ${key} no es válido.`);
    }
    if (typeof allowed !== 'boolean') {
      throw new Error(`El permiso ${key} debe ser verdadero o falso.`);
    }
    result[key as ModulePermission] = allowed;
  }

  if (role === 'panel-editor' && result.usuarios) {
    throw new Error('El rol Editor no puede recibir permiso para administrar usuarios.');
  }
  return result;
}

function presentUser(user: UserRecord) {
  const permisos = { ...emptyPermissions(), ...(user.permisos ?? {}) };
  return {
    id: user.id,
    nombre: user.nombreCompleto || user.username,
    correo: user.email,
    rol: user.role?.type ?? null,
    rolNombre: user.role?.name ?? null,
    activo: !user.blocked,
    pendiente: !!user.invitationHash,
    confirmado: user.confirmed,
    permisos,
    ultimoAcceso: user.ultimoAcceso ?? null,
  };
}

async function getRole(strapi: Core.Strapi, type: string) {
  if (!ROLE_TYPES.includes(type as RoleType)) return null;
  return strapi.db.query(ROLE_UID).findOne({ where: { type } });
}

async function isLastActiveAdmin(strapi: Core.Strapi, user: UserRecord) {
  if (user.role?.type !== 'panel-admin' || user.blocked) return false;
  const activeAdmins = await strapi.db.query(USER_UID).count({
    where: { blocked: false, role: { type: 'panel-admin' } },
  });
  return activeAdmins <= 1;
}

function getUserService(strapi: Core.Strapi) {
  return strapi.plugin('users-permissions').service('user') as {
    remove(where: { id: number }): Promise<unknown>;
    add(data: Record<string, unknown>): Promise<UserRecord>;
    edit(id: number, data: Record<string, unknown>): Promise<UserRecord>;
  };
}

function digest(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

class DeliveryError extends Error {}

async function invite(strapi: Core.Strapi, email: string, save: (fields: Record<string, unknown>) => Promise<UserRecord>) {
  const token = randomBytes(32).toString('hex');
  const base = process.env.PANEL_RESET_PASSWORD_URL || (process.env.NODE_ENV !== 'production' ? 'http://localhost:3000' : '');
  return strapi.db.transaction(async () => {
    const user = await save({
      blocked: true, confirmed: false, resetPasswordToken: null,
      invitationHash: digest(token),
      invitationExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    });
    try {
      const url = new URL('/panel/invitacion', base);
      if (process.env.NODE_ENV === 'production' && url.protocol !== 'https:') throw new Error();
      url.hash = token;
      await strapi.plugin('email').service('email').send({
        to: email,
        ...accountEmail('invite', url.href),
      });
    } catch {
      throw new DeliveryError('No se pudo enviar la invitación. Revisá el servicio de correo e intentá de nuevo.');
    }
    return user;
  });
}

export default {
  async acceptInvitation(ctx: AdminUsersContext) {
    const strapi = (globalThis as typeof globalThis & { strapi: Core.Strapi }).strapi;
    const { code, password, passwordConfirmation } = (ctx.request.body || {}) as Record<string, unknown>;
    const invalid = 'La invitación venció o ya no es válida. Pedí otra al administrador.';
    if (typeof code !== 'string' || !/^[a-f0-9]{64}$/.test(code)) return ctx.badRequest(invalid);
    if (typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password) > 72 || password !== passwordConfirmation)
      return ctx.badRequest('Revisá la contraseña y su confirmación.');
    const accepted = await strapi.db.transaction(async () => {
      const users = strapi.db.query(USER_UID);
      const where = { invitationHash: digest(code), blocked: true, confirmed: false, invitationExpiresAt: { $gt: new Date().toISOString() } };
      const user = await users.findOne({ where, select: ['id'] });
      if (!user) return false;
      // Only one submission can claim this invitation, even with simultaneous requests.
      const claim = await users.updateMany({ where: { ...where, id: user.id }, data: { invitationHash: null, invitationExpiresAt: null } });
      if (claim.count !== 1) return false;
      await getUserService(strapi).edit(user.id, { password, confirmed: true, blocked: false, resetPasswordToken: null });
      return true;
    });
    if (!accepted) return ctx.badRequest(invalid);
    ctx.body = { ok: true };
  },

  async me(ctx: AdminUsersContext) {
    const strapi = (globalThis as typeof globalThis & { strapi: Core.Strapi }).strapi;
    const userId = ctx.state.user?.id;
    if (!userId) return ctx.forbidden('Se requiere una sesión válida.');

    const user = await strapi.db.query(USER_UID).findOne({
      where: { id: userId, blocked: false },
      select: ['id', 'documentId', 'username', 'nombreCompleto', 'email', 'permisos'],
      populate: { role: { select: ['name', 'type'] } },
    }) as UserRecord | null;
    if (!user || !user.role || !ROLE_TYPES.includes(user.role.type)) {
      return ctx.forbidden('La cuenta no tiene un rol habilitado para el panel.');
    }

    ctx.body = {
      data: {
        id: user.id,
        nombre: user.nombreCompleto || user.username,
        correo: user.email,
        rol: user.role.type,
        superAdmin: user.role.type === 'panel-admin' && (await getOwner(strapi)) === user.documentId,
        permisos: Object.fromEntries(
          MODULES.map((module) => [module, user.role?.type === 'panel-admin' || (module !== 'usuarios' && user.permisos?.[module] === true)]),
        ),
      },
    };
  },

  async find(ctx: AdminUsersContext) {
    const strapi = (globalThis as typeof globalThis & { strapi: Core.Strapi }).strapi;
    const query = ctx.query;
    const page = Number((query.page as string) ?? 1);
    const pageSize = Number((query.pageSize as string) ?? DEFAULT_PAGE_SIZE);
    const q = typeof query.q === 'string' ? query.q.trim() : '';
    const role = typeof query.role === 'string' ? query.role : '';
    const estado = typeof query.estado === 'string' ? query.estado : '';

    if (!Number.isInteger(page) || page < 1) return ctx.badRequest('page debe ser un entero positivo.');
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > MAX_PAGE_SIZE) {
      return ctx.badRequest(`pageSize debe estar entre 1 y ${MAX_PAGE_SIZE}.`);
    }
    if (q.length > 100) return ctx.badRequest('q no puede superar 100 caracteres.');

    const panelRole = { type: { $in: [...ROLE_TYPES] } };
    const where: Record<string, unknown> = { role: panelRole };
    if (q) {
      where.$or = [
        { username: { $containsi: q } },
        { nombreCompleto: { $containsi: q } },
        { email: { $containsi: q } },
      ];
    }
    if (role) {
      if (!ROLE_TYPES.includes(role as RoleType)) return ctx.badRequest('role debe ser panel-admin o panel-editor.');
      where.role = { type: role };
    }
    if (estado) {
      if (!['activo', 'inactivo', 'pendiente'].includes(estado)) return ctx.badRequest('estado debe ser activo o inactivo.');
      where.blocked = estado !== 'activo';
      where.invitationHash = { $null: estado !== 'pendiente' };
    }

    const [users, total] = await strapi.db.query(USER_UID).findWithCount({
      where,
      select: ['id', 'documentId', 'username', 'nombreCompleto', 'email', 'blocked', 'confirmed', 'invitationHash', 'permisos', 'ultimoAcceso'],
      populate: { role: { select: ['name', 'type'] } },
      orderBy: { nombreCompleto: 'asc', username: 'asc' },
      offset: (page - 1) * pageSize,
      limit: pageSize,
    }) as [UserRecord[], number];

    const roles = await strapi.db.query(ROLE_UID).findMany({
      where: { type: { $in: ROLE_TYPES } },
      select: ['id', 'type'],
    }) as Array<{ id: number; type: RoleType }>;
    const roleCounts = await Promise.all(roles.map(async (item) => ({
      type: item.type,
      total: await strapi.db.query(USER_UID).count({ where: { role: { id: item.id } } }),
    })));

    const owner = await getOwner(strapi);
    ctx.body = {
      data: users.map(user => ({ ...presentUser(user), superAdmin: user.documentId === owner })),
      meta: {
        pagination: { page, pageSize, pageCount: Math.ceil(total / pageSize), total },
        resumen: {
          total: await strapi.db.query(USER_UID).count({ where: { role: panelRole } }),
          activos: await strapi.db.query(USER_UID).count({ where: { role: panelRole, blocked: false } }),
          inactivos: await strapi.db.query(USER_UID).count({ where: { role: panelRole, blocked: true, invitationHash: { $null: true } } }),
          porRol: Object.fromEntries(roleCounts.map((item) => [item.type, item.total])),
        },
      },
    };
  },

  async create(ctx: AdminUsersContext) {
    const strapi = (globalThis as typeof globalThis & { strapi: Core.Strapi }).strapi;
    const input = ctx.request.body as Record<string, unknown> | undefined;
    const nombre = typeof input?.nombre === 'string' ? input.nombre.trim() : '';
    const correo = typeof input?.correo === 'string' ? input.correo.trim().toLowerCase() : '';
    const roleType = typeof input?.rol === 'string' ? input.rol : '';

    if (!nombre || nombre.length > 120) return ctx.badRequest('nombre es obligatorio y debe tener hasta 120 caracteres.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return ctx.badRequest('correo debe ser una dirección válida.');
    if (input && ['password', 'contrasena', 'activo'].some(key => key in input)) return ctx.badRequest('La cuenta se activa por invitación.');
    if (!ROLE_TYPES.includes(roleType as RoleType)) return ctx.badRequest('rol debe ser panel-admin o panel-editor.');

    let permisos: PermissionMap;
    try {
      permisos = parsePermissions(input?.permisos, roleType as RoleType);
    } catch (error) {
      return ctx.badRequest((error as Error).message);
    }
    if (await strapi.db.query(USER_UID).findOne({
      where: { $or: [{ email: { $eqi: correo } }, { username: correo }] },
      select: ['id'],
    })) {
      return ctx.badRequest('Ya existe una cuenta con ese correo.');
    }
    const role = await getRole(strapi, roleType);
    if (!role) return ctx.badRequest('El rol solicitado no está configurado.');

    try {
      const created = await invite(strapi, correo, fields => getUserService(strapi).add({
        username: correo, nombreCompleto: nombre, email: correo, provider: 'local', role: role.id, permisos, ...fields,
      }));
      ctx.created(presentUser({ ...created, role }));
    } catch (error) {
      if (error instanceof DeliveryError) return ctx.badRequest(error.message);
      throw error;
    }
  },

  async transfer(ctx: AdminUsersContext) {
    const app = (globalThis as typeof globalThis & { strapi: Core.Strapi }).strapi;
    const id = Number(ctx.params.id);
    const email = (ctx.request.body as { correo?: unknown })?.correo;
    if (!Number.isSafeInteger(id) || id < 1 || id === ctx.state.user?.id || typeof email !== 'string')
      return ctx.badRequest('Seleccioná otro administrador activo.');
    return withOwnerLock(app, async owner => {
      const users = app.db.query(USER_UID);
      const eligible = { blocked: false, confirmed: true, role: { type: 'panel-admin' } };
      if (!owner || !ctx.state.user?.id || !await users.findOne({
        where: { ...eligible, id: ctx.state.user.id, documentId: owner }, select: ['id'],
      })) return ctx.forbidden('Solo el superadministrador puede transferir el control.');
      const target = await users.findOne({
        where: { ...eligible, id, email: { $eqi: email.trim() } }, select: ['documentId'],
      });
      if (!target) return ctx.badRequest('Verificá el correo y que sea un administrador activo y confirmado.');
      await setOwner(app, target.documentId);
      ctx.body = { data: { id } };
    });
  },

  async update(ctx: AdminUsersContext) {
    const strapi = (globalThis as typeof globalThis & { strapi: Core.Strapi }).strapi;
    const id = Number(ctx.params.id);
    if (!Number.isInteger(id) || id < 1) return ctx.badRequest('id debe ser un entero positivo.');
    const input = ctx.request.body as Record<string, unknown> | undefined;
    return withOwnerLock(strapi, async owner => {
      const current = await strapi.db.query(USER_UID).findOne({
        where: { id },
        populate: { role: { select: ['id', 'name', 'type'] } },
      }) as UserRecord | null;
      if (!current?.role || !ROLE_TYPES.includes(current.role.type)) return ctx.notFound('Usuario no encontrado.');

      if (current.documentId === owner && ctx.state.user?.id !== id)
        return ctx.forbidden('La cuenta del superadministrador está protegida.');
      if (!owner && current.role.type === 'panel-admin' && ctx.state.user?.id !== id)
        return ctx.forbidden('Configurá primero el superadministrador del panel.');
      const changesSensitiveFields = ['rol', 'permisos', 'activo', 'reenviar'].some((field) => input && field in input);
      if (changesSensitiveFields && ctx.state.user?.id === id) {
        return ctx.forbidden('No podés cambiar tu propio rol, permisos o estado.');
      }

      const update: Record<string, unknown> = {};
      if (input?.nombre !== undefined) {
        if (typeof input.nombre !== 'string' || !input.nombre.trim() || input.nombre.trim().length > 120) {
          return ctx.badRequest('nombre debe tener entre 1 y 120 caracteres.');
        }
        update.nombreCompleto = input.nombre.trim();
      }
      if (input && ['password', 'contrasena', 'correo', 'email'].some(key => key in input))
        return ctx.badRequest('No se puede modificar el correo ni la contraseña desde Usuarios.');
      if (input?.reenviar === true || (input?.activo === true && !current.confirmed)) {
        if (current.confirmed || !current.blocked || (input.reenviar && !current.invitationHash))
          return ctx.badRequest('La cuenta no tiene una invitación pendiente.');
        try {
          const sent = await invite(strapi, current.email, async fields => {
            const result = await strapi.db.query(USER_UID).updateMany({
              where: { id, blocked: true, confirmed: false, invitationHash: current.invitationHash ?? null },
              data: fields,
            });
            if (!result.count) throw new DeliveryError('La cuenta cambió. Actualizá la página.');
            return { ...current, ...fields };
          });
          ctx.body = presentUser(sent);
          return;
        } catch (error) {
          if (error instanceof DeliveryError) return ctx.badRequest(error.message);
          throw error;
        }
      }
      if (input?.activo !== undefined) {
        if (typeof input.activo !== 'boolean') return ctx.badRequest('Estado no válido.');
        update.blocked = !input.activo;
        if (!input.activo) Object.assign(update, { invitationHash: null, invitationExpiresAt: null, resetPasswordToken: null });
      }
      const nextRoleType = input?.rol === undefined ? current.role?.type : input.rol;
      if (typeof nextRoleType !== 'string' || !ROLE_TYPES.includes(nextRoleType as RoleType)) {
        return ctx.badRequest('rol debe ser panel-admin o panel-editor.');
      }
      if (input?.rol !== undefined) {
        const role = await getRole(strapi, nextRoleType);
        if (!role) return ctx.badRequest('El rol solicitado no está configurado.');
        update.role = role.id;
      }
      if (input?.permisos !== undefined) {
        try {
          update.permisos = parsePermissions(input.permisos, nextRoleType as RoleType);
        } catch (error) {
          return ctx.badRequest((error as Error).message);
        }
      } else if (input?.rol === 'panel-editor' && current.role?.type !== 'panel-editor') {
        update.permisos = emptyPermissions();
      }

      const remainsActiveAdmin = nextRoleType === 'panel-admin'
        && (update.blocked === undefined ? !current.blocked : update.blocked === false);
      const wasActiveAdmin = current.role?.type === 'panel-admin' && !current.blocked;
      if (wasActiveAdmin && !remainsActiveAdmin && await isLastActiveAdmin(strapi, current)) {
        return ctx.badRequest('No se puede desactivar o cambiar el rol del último Admin activo.');
      }

      const updated = await getUserService(strapi).edit(id, update);
      ctx.body = presentUser({ ...updated, role: await getRole(strapi, nextRoleType) });
    });
  },

  async remove(ctx: AdminUsersContext) {
    const strapi = (globalThis as typeof globalThis & { strapi: Core.Strapi }).strapi;
    const id = Number(ctx.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return ctx.badRequest('Usuario no válido.');
    if (ctx.state.user?.id === id) return ctx.forbidden('No podés eliminar tu propia cuenta.');
    return withOwnerLock(strapi, async owner => {
      const current = await strapi.db.query(USER_UID).findOne({
        where: { id, role: { type: { $in: [...ROLE_TYPES] } } },
        populate: { role: { select: ['type'] } },
      }) as UserRecord | null;
      if (!current) return ctx.notFound('Usuario no encontrado.');
      if (current.documentId === owner || (!owner && current.role?.type === 'panel-admin'))
        return ctx.forbidden('La cuenta del superadministrador está protegida.');
      if (await isLastActiveAdmin(strapi, current)) {
        return ctx.badRequest('Debe quedar al menos un administrador activo.');
      }
      await getUserService(strapi).remove({ id });
      ctx.body = { data: { id } };
    });
  },
};
