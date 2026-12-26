type PluginContentType = {
  schema: {
    attributes: Record<string, unknown>;
  };
};

type UsersPermissionsPlugin = {
  contentTypes: { user: PluginContentType };
};

export default (plugin: UsersPermissionsPlugin) => {
  plugin.contentTypes.user.schema.attributes.nombreCompleto = { type: 'string' };
  plugin.contentTypes.user.schema.attributes.permisos = {
    type: 'json',
    default: {
      productos: false,
      categorias: false,
      marcas: false,
      promociones: false,
      banners: false,
      sucursales: false,
      informacionNegocio: false,
      usuarios: false,
    },
  };
  plugin.contentTypes.user.schema.attributes.ultimoAcceso = { type: 'datetime' };

  const fields = plugin.contentTypes.user.schema.attributes;
  fields.invitationHash = { type: 'string', private: true, configurable: false };
  fields.invitationExpiresAt = { type: 'datetime', private: true, configurable: false };
  return plugin;
};
