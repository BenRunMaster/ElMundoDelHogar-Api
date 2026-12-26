import { accountEmail, configureEmailLogo } from './utils/panel-email';
import type { Core } from '@strapi/strapi';

const PANEL_ROLES = [
  {
    name: 'Admin',
    type: 'panel-admin',
    description: 'Administrador del panel interno de El Mundo del Hogar.',
  },
  {
    name: 'Editor',
    type: 'panel-editor',
    description: 'Editor del panel interno con permisos asignados por módulo.',
  },
] as const;

async function ensurePanelRoles(strapi: Core.Strapi) {
  const roleQuery = strapi.db.query('plugin::users-permissions.role');
  const permissionQuery = strapi.db.query('plugin::users-permissions.permission');
  const selfServiceActions = [
    'api::usuario.usuario.me',
    'plugin::users-permissions.user.me',
    'plugin::users-permissions.auth.changePassword',
    'plugin::users-permissions.auth.logout',
    'plugin::users-permissions.auth.getSessions',
    'plugin::users-permissions.auth.revokeSession',
  ];
  const adminActions = [
    'api::usuario.usuario.find',
    'api::usuario.usuario.create',
    'api::usuario.usuario.update',
    'api::usuario.usuario.remove',
  ];
  const catalogActions = [
    'api::producto.producto.adminFind',
    'api::producto.producto.adminFindOne',
    'api::producto.producto.adminCreate',
    'api::producto.producto.adminUploadMedia',
    'api::producto.producto.adminUpdate',
    'api::producto.producto.adminDelete',
    'api::producto.producto.adminSetActive',
    'api::producto.producto.adminPublish',
    'api::producto.producto.adminUnpublish',
    'api::categoria.categoria.adminFind',
    'api::categoria.categoria.adminFindOne',
    'api::categoria.categoria.adminCreate',
    'api::categoria.categoria.adminUploadMedia',
    'api::categoria.categoria.adminUpdate',
    'api::categoria.categoria.adminDelete',
    'api::categoria.categoria.adminPublish',
    'api::categoria.categoria.adminUnpublish',
    'api::marca.marca.adminFind',
    'api::marca.marca.adminFindOne',
    'api::marca.marca.adminCreate',
    'api::marca.marca.adminUploadMedia',
    'api::marca.marca.adminUpdate',
    'api::marca.marca.adminDelete',
    'api::marca.marca.adminPublish',
    'api::marca.marca.adminUnpublish',
    'api::promocion.promocion.adminFind',
    'api::promocion.promocion.adminFindOne',
    'api::promocion.promocion.adminCreate',
    'api::promocion.promocion.adminUploadMedia',
    'api::promocion.promocion.adminUpdate',
    'api::promocion.promocion.adminDelete',
    'api::promocion.promocion.adminPublish',
    'api::promocion.promocion.adminUnpublish',
    'api::banner.banner.adminFind',
    'api::banner.banner.adminFindOne',
    'api::banner.banner.adminCreate',
    'api::banner.banner.adminUploadMedia',
    'api::banner.banner.adminUpdate',
    'api::banner.banner.adminDelete',
    'api::banner.banner.adminPublish',
    'api::banner.banner.adminUnpublish',
    'api::sucursal.sucursal.adminFind',
    'api::sucursal.sucursal.adminFindOne',
    'api::sucursal.sucursal.adminCreate',
    'api::sucursal.sucursal.adminUploadMedia',
    'api::sucursal.sucursal.adminUpdate',
    'api::sucursal.sucursal.adminDelete',
    'api::sucursal.sucursal.adminPublish',
    'api::sucursal.sucursal.adminUnpublish',
    'api::informacion-negocio.informacion-negocio.adminFind',
    'api::informacion-negocio.informacion-negocio.adminUpdate',
    'api::informacion-negocio.informacion-negocio.adminPublish',
    'api::informacion-negocio.informacion-negocio.adminUploadMedia',
    'api::contacto.contacto.adminFind',
    'api::contacto.contacto.adminUpdate',
    'api::dashboard.dashboard.resumen',
    'api::dashboard.dashboard.actividad',
  ];

  for (const role of PANEL_ROLES) {
    let existing = await roleQuery.findOne({ where: { type: role.type } });
    if (!existing) {
      existing = await roleQuery.create({ data: role });
    } else if (existing.name !== role.name || existing.description !== role.description) {
      existing = await roleQuery.update({ where: { id: existing.id }, data: role });
    }

    for (const action of [...selfServiceActions, ...catalogActions]) {
      const permission = await permissionQuery.findOne({
        where: { action, role: { id: existing.id } },
      });
      if (!permission) {
        await permissionQuery.create({ data: { action, role: existing.id } });
      }
    }

    if (role.type === 'panel-admin') {
      for (const action of adminActions) {
        const permission = await permissionQuery.findOne({
          where: { action, role: { id: existing.id } },
        });
        if (!permission) {
          await permissionQuery.create({ data: { action, role: existing.id } });
        }
      }
    }
  }
}

export default {
  /**
   * An asynchronous register function that runs before
   * your application is initialized.
   *
   * This gives you an opportunity to extend code.
   */
  register(/* { strapi }: { strapi: Core.Strapi } */) {},

  /**
   * An asynchronous bootstrap function that runs before
   * your application gets started.
   *
   * This gives you an opportunity to set up your data model,
   * run jobs, or perform some special logic.
   */
  async bootstrap({ strapi }: { strapi: Core.Strapi }) {
    const pluginStore = strapi.store({ type: 'plugin', name: 'users-permissions' });
    const advanced = (await pluginStore.get({ key: 'advanced' })) ?? {};
    const resetPasswordUrl = process.env.PANEL_RESET_PASSWORD_URL
      || (process.env.NODE_ENV === 'production' ? undefined : 'http://localhost:3000/panel/restablecer-contrasena');

    // Panel users are provisioned by an authorized administrator, never through
    // the public self-registration endpoint.
    await pluginStore.set({
      key: 'advanced',
      value: {
        ...advanced,
        allow_register: false,
        default_role: 'panel-editor',
        ...(resetPasswordUrl
          ? { email_reset_password: resetPasswordUrl }
          : {}),
      },
    });

    configureEmailLogo(strapi);
    const emails = await pluginStore.get({ key: 'email' }) as {
      reset_password?: { options?: { message?: string; object?: string; from?: { name: string; email: string } } };
    } | null;
    const reset = emails?.reset_password?.options;
    // Leave independently customized templates and sender addresses intact.
    if (reset && (reset.message?.includes('We heard that you lost your password') ||
      reset.message?.includes('<!-- emdh-reset -->'))) {
      const mail = accountEmail('reset', '<%= URL %>?code=<%= TOKEN %>');
      const message = '<!-- emdh-reset -->' + mail.html;
      if (reset.message !== message || reset.object !== mail.subject) {
        reset.message = message;
        reset.object = mail.subject;
        if (reset.from?.email === 'no-reply@strapi.io') {
          reset.from = { name: 'El Mundo del Hogar', email: process.env.EMAIL_DEFAULT_FROM || 'no-reply@localhost' };
        }
        await pluginStore.set({ key: 'email', value: emails });
      }
    }

    await ensurePanelRoles(strapi);
  },
};
