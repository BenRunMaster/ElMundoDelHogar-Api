// Run on the API host after building the current Strapi release.
const { createStrapi } = require('@strapi/strapi');
async function main() {
  const [email, mode] = process.argv.slice(2);
  if (!email || (mode && mode !== '--recover')) throw new Error('Uso: npm run panel:owner -- correo [--recover]');
  const { withOwnerLock, setOwner } = require('../dist/src/utils/panel-owner');
  const app = await createStrapi({ distDir: './dist' }).load();
  try {
    await withOwnerLock(app, async owner => {
      const target = await app.db.query('plugin::users-permissions.user').findOne({
        where: { email: { $eqi: email.trim() }, role: { type: 'panel-admin' }, blocked: false, confirmed: true },
        select: ['documentId', 'id'],
      });
      if (!target) throw new Error('Se requiere un administrador del panel activo y confirmado.');
      if (owner && owner !== target.documentId && mode !== '--recover')
        throw new Error('Ya existe un superadministrador. Usá la transferencia desde Usuarios.');
      await setOwner(app, target.documentId);
      console.log('Superadministrador del panel asignado al usuario ' + target.id);
    });
  } finally {
    await app.destroy();
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
