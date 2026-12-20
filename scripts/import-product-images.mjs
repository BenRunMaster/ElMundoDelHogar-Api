import { createRequire } from 'node:module';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';

// Carga las fotos por código y las relaciona con productos ya existentes.
const require = createRequire(import.meta.url);
const { compileStrapi, createStrapi } = require('@strapi/strapi');
const imagesDirectory = process.argv[2];

if (!imagesDirectory) {
  console.error('Uso: node scripts/import-product-images.mjs <carpeta-con-las-imagenes>');
  process.exit(1);
}

const fileNames = (await readdir(imagesDirectory)).filter((name) => /\.jpe?g$/i.test(name));
if (fileNames.length === 0) throw new Error('No se encontraron imágenes JPG en la carpeta indicada.');
if (fileNames.length !== new Set(fileNames).size) throw new Error('Hay nombres de archivo duplicados.');

const appContext = await compileStrapi();
const strapi = await createStrapi(appContext).load();
let cerrandoStrapi = false;
process.on('unhandledRejection', (error) => {
  if (cerrandoStrapi && error instanceof Error && error.message === 'aborted') {
    console.warn('Strapi canceló una adquisición pendiente del pool al cerrar; las escrituras ya habían finalizado.');
    return;
  }
  console.error('Error asíncrono no controlado durante la carga:', error);
  process.exitCode = 1;
});

try {
  const productos = await strapi.documents('api::producto.producto').findMany({
    status: 'draft',
    fields: ['documentId', 'codigoInterno', 'nombre'],
    limit: 1000,
  });
  const porCodigo = new Map(productos.map((producto) => [producto.codigoInterno, producto]));
  const asignaciones = new Map();

  for (const fileName of fileNames) {
    const codeFromName = path.parse(fileName).name;
    const exactMatch = porCodigo.get(codeFromName);
    const galleryMatch = codeFromName.match(/^(.*)-(\d+)$/);
    const producto = exactMatch ?? (galleryMatch ? porCodigo.get(galleryMatch[1]) : undefined);
    if (!producto) throw new Error(`No existe un producto para la imagen ${fileName}.`);
    const isGallery = !exactMatch && Boolean(galleryMatch);
    const entry = asignaciones.get(producto.documentId) ?? { producto, principal: null, galeria: [] };
    if (isGallery) {
      entry.galeria.push({ fileName, order: Number(galleryMatch[2]) });
    } else {
      if (entry.principal) throw new Error(`Hay más de una imagen principal para ${producto.codigoInterno}.`);
      entry.principal = { fileName };
    }
    asignaciones.set(producto.documentId, entry);
  }

  for (const entry of asignaciones.values()) {
    entry.galeria.sort((a, b) => a.order - b.order);
    if (entry.galeria.length > 4) throw new Error(`La galería de ${entry.producto.codigoInterno} excede cuatro imágenes.`);
  }

  const servicioArchivos = strapi.plugin('upload').service('upload');
  const mediosPorNombre = new Map();
  for (const fileName of fileNames) {
    const existing = await servicioArchivos.findMany({ filters: { name: { $eq: fileName } }, limit: 1 });
    if (existing[0]) {
      mediosPorNombre.set(fileName, existing[0]);
      continue;
    }
    const filePath = path.join(imagesDirectory, fileName);
    const fileStat = await stat(filePath);
    const code = path.parse(fileName).name.replace(/-\d+$/, '');
    const producto = porCodigo.get(path.parse(fileName).name) ?? porCodigo.get(code);
    const [media] = await servicioArchivos.upload({
      data: { fileInfo: { name: fileName, alternativeText: producto.nombre } },
      files: [{ filepath: filePath, originalFilename: fileName, mimetype: 'image/jpeg', size: fileStat.size }],
    });
    mediosPorNombre.set(fileName, media);
    if (mediosPorNombre.size % 10 === 0) console.log(`Imágenes cargadas: ${mediosPorNombre.size}/${fileNames.length}`);
  }

  for (const { producto, principal, galeria } of asignaciones.values()) {
    const data = {};
    if (principal) data.imagenPrincipal = mediosPorNombre.get(principal.fileName).id;
    if (galeria.length) data.galeria = galeria.map(({ fileName }) => mediosPorNombre.get(fileName).id);
    await strapi.documents('api::producto.producto').update({
      documentId: producto.documentId,
      data,
      status: 'published',
    });
  }

  console.log(JSON.stringify({
    imagenes: mediosPorNombre.size,
    productosActualizados: asignaciones.size,
    imagenesPrincipales: [...asignaciones.values()].filter(({ principal }) => principal).length,
    imagenesGaleria: [...asignaciones.values()].reduce((total, { galeria }) => total + galeria.length, 0),
  }, null, 2));
} finally {
  cerrandoStrapi = true;
  await strapi.destroy();
}
