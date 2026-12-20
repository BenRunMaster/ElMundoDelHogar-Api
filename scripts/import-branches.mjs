import { createRequire } from 'node:module';
import path from 'node:path';
import { stat } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const { compileStrapi, createStrapi } = require('@strapi/strapi');
const directory = path.resolve(process.argv[2] || 'data/sucursales');
const branches = [
  { nombre: 'Casa Matriz', ciudad: 'Usulután', telefono: '2628-4600', direccion: 'Calle Grimaldi y 8a. Avenida Sur #34, Usulután', orden: 1, image: '01-casa-matriz.jpeg' },
  { nombre: 'Sucursal Usulután', ciudad: 'Usulután', telefono: '2628-4600', direccion: 'Calle Grimaldi #35, Usulután', orden: 2, image: '02-usulutan.jpeg' },
  { nombre: 'Sucursal Jiquilisco', ciudad: 'Jiquilisco', telefono: '2663-9103', direccion: '2a Calle Oriente y 4a Av. Sur, Jiquilisco', orden: 3, image: '03-jiquilisco.jpeg' },
  { nombre: 'Sucursal El Tránsito', ciudad: 'El Tránsito', telefono: '2616-0435', direccion: '4a Calle Oriente, Av. Ferrocarril #2, El Tránsito', orden: 4, image: '04-el-transito.jpeg' },
  { nombre: 'Sucursal Santiago de María', ciudad: 'Santiago de María', telefono: '2663-0152', direccion: 'Calle Masferrer y 1a. Ave. Norte, Santiago de María', orden: 5, image: '05-santiago-de-maria.jpeg' },
];

const appContext = await compileStrapi();
const strapi = await createStrapi(appContext).load();
let closing = false;
process.on('unhandledRejection', (error) => {
  if (closing && error instanceof Error && error.message === 'aborted') return;
  console.error('Error asíncrono durante la carga:', error);
  process.exitCode = 1;
});

try {
  const uid = 'api::sucursal.sucursal';
  const documents = strapi.documents(uid);
  const existing = await documents.findMany({ status: 'draft', fields: ['documentId', 'nombre'], limit: 1000 });
  const byName = new Map(existing.map((item) => [item.nombre, item]));
  const upload = strapi.plugin('upload').service('upload');
  const results = [];

  for (const branch of branches) {
    const filePath = path.join(directory, branch.image);
    const fileStat = await stat(filePath);
    const existingMedia = await upload.findMany({ filters: { name: { $eq: branch.image } }, limit: 1 });
    const [media] = existingMedia.length ? existingMedia : await upload.upload({
      data: { fileInfo: { name: branch.image, alternativeText: `Fachada de ${branch.nombre}` } },
      files: [{ filepath: filePath, originalFilename: branch.image, mimetype: 'image/jpeg', size: fileStat.size }],
    });
    const data = { nombre: branch.nombre, ciudad: branch.ciudad, telefono: branch.telefono, direccion: branch.direccion, orden: branch.orden, activo: true, imagen: media.id };
    const current = byName.get(branch.nombre);
    let document = current
      ? await documents.update({ documentId: current.documentId, data, status: 'draft' })
      : await documents.create({ data, status: 'draft' });
    document = await documents.publish({ documentId: document.documentId });
    results.push({ nombre: document.nombre, telefono: document.telefono, orden: document.orden, imagen: branch.image, documentId: document.documentId });
    console.log(`${branch.orden}/5 ${branch.nombre}: guardada y publicada`);
  }
  console.log(JSON.stringify({ sucursales: results.length, resultados: results }, null, 2));
} finally {
  closing = true;
  await strapi.destroy();
}
