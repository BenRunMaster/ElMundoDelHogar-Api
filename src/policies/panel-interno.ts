import type { Core } from '@strapi/strapi';

type PolicyContext = { state: { user?: { id?: number } } };

export default async (context: PolicyContext) => {
  const userId = context.state.user?.id;
  if (!userId) return false;

  const strapi = (globalThis as typeof globalThis & { strapi: Core.Strapi }).strapi;
  const user = await strapi.db.query('plugin::users-permissions.user').findOne({
    where: { id: userId, blocked: false },
    populate: { role: { select: ['type'] } },
  }) as { role?: { type?: string } } | null;

  return user?.role?.type === 'panel-admin' || user?.role?.type === 'panel-editor';
};
