export default {
  routes: [
    {
      method: 'POST',
      path: '/panel/aceptar-invitacion',
      handler: 'usuario.acceptInvitation',
      config: { auth: false, middlewares: ['plugin::users-permissions.rateLimit'] },
    },
    {
      method: 'GET',
      path: '/panel/me',
      handler: 'usuario.me',
      config: {
        auth: { scope: ['api::usuario.usuario.me'] },
        policies: ['global::panel-interno'],
      },
    },
    {
      method: 'GET',
      path: '/admin/usuarios',
      handler: 'usuario.find',
      config: {
        auth: { scope: ['api::usuario.usuario.find'] },
        policies: ['global::panel-admin'],
      },
    },
    {
      method: 'POST',
      path: '/admin/usuarios',
      handler: 'usuario.create',
      config: {
        auth: { scope: ['api::usuario.usuario.create'] },
        policies: ['global::panel-admin'],
      },
    },
    {
      method: 'PUT',
      path: '/admin/usuarios/:id',
      handler: 'usuario.update',
      config: {
        auth: { scope: ['api::usuario.usuario.update'] },
        policies: ['global::panel-admin'],
      },
    },
    {
      method: 'POST',
      path: '/admin/usuarios/:id/transferir',
      handler: 'usuario.transfer',
      config: {
        auth: { scope: ['api::usuario.usuario.update'] },
        policies: ['global::panel-admin'],
      },
    },
    {
      method: 'DELETE',
      path: '/admin/usuarios/:id',
      handler: 'usuario.remove',
      config: {
        auth: { scope: ['api::usuario.usuario.remove'] },
        policies: ['global::panel-admin'],
      },
    },
  ],
};
