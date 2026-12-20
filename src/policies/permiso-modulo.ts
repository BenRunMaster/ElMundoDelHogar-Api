import type { Core } from '@strapi/strapi';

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

type PolicyContext = { state: { user?: { id?: number } } };

export default async (policyContext: PolicyContext, config: { modulo?: string }) => {
  const userId = policyContext.state.user?.id;
  if (!userId || !config.modulo) return false;
  if (!(MODULES as readonly string[]).includes(config.modulo)) return false;

  const strapi = (globalThis as typeof globalThis & { strapi: Core.Strapi }).strapi;
  const user = await strapi.db.query('plugin::users-permissions.user').findOne({
    where: { id: userId, blocked: false },
    select: ['permisos'],
    populate: { role: { select: ['type'] } },
  }) as { permisos?: Record<string, unknown>; role?: { type?: string } } | null;

  if (user?.role?.type === 'panel-admin') return true;
  return user?.role?.type === 'panel-editor' && user.permisos?.[config.modulo] === true;
};
