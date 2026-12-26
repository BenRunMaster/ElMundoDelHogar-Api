import type { Core } from '@strapi/strapi';

const key = 'panel-owner-document-id';

export async function getOwner(app: Core.Strapi): Promise<string | null> {
  const value = await app.store.get({ type: 'core', key });
  return typeof value === 'string' && value ? value : null;
}

export async function setOwner(app: Core.Strapi, documentId: string) {
  if (!documentId) throw new Error('La cuenta no tiene identificador.');
  await app.store.set({ type: 'core', key, value: documentId });
}

// Serialize transfers, edits and deletions on a stable row, including initial setup.
export function withOwnerLock<T>(app: Core.Strapi, run: (owner: string | null) => Promise<T>) {
  return app.db.transaction(async ({ trx }) => {
    const table = app.db.metadata.get('plugin::users-permissions.role').tableName;
    const role = await trx(table).where({ type: 'panel-admin' }).forUpdate().first('id');
    if (!role) throw new Error('Falta el rol de administrador.');
    return run(await getOwner(app));
  });
}
