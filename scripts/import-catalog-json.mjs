import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';

// Importa categorías, marcas y productos desde los JSON preparados para el catálogo.
// Las relaciones se resuelven por nombre y el proceso se puede repetir sin duplicar.
const require = createRequire(import.meta.url);
const { compileStrapi, createStrapi } = require('@strapi/strapi');

const [categoriesPath, brandsPath, productsPath] = process.argv.slice(2);

if (!categoriesPath || !brandsPath || !productsPath) {
  console.error('Uso: node scripts/import-catalog-json.mjs <categorias.json> <marcas.json> <productos.json>');
  process.exit(1);
}

async function readArray(filePath, label) {
  const parsed = JSON.parse(await readFile(filePath, 'utf8'));
  if (!Array.isArray(parsed)) throw new Error(`${label} debe contener un arreglo JSON.`);
  return parsed;
}

const categorias = await readArray(categoriesPath, 'categorias.json');
const marcas = await readArray(brandsPath, 'marcas.json');
const productos = await readArray(productsPath, 'productos.json');

function assertUnique(items, key, label) {
  const values = items.map((item) => item[key]);
  if (values.some((value) => typeof value !== 'string' || !value.trim())) {
    throw new Error(`${label} contiene un valor vacío o inválido en ${key}.`);
  }
  if (new Set(values).size !== values.length) throw new Error(`${label} contiene valores duplicados en ${key}.`);
}

assertUnique(categorias, 'nombre', 'categorias.json');
assertUnique(marcas, 'nombre', 'marcas.json');
assertUnique(productos, 'codigoInterno', 'productos.json');

const categoriasPorNombre = new Set(categorias.map(({ nombre }) => nombre));
const marcasPorNombre = new Set(marcas.map(({ nombre }) => nombre));
for (const producto of productos) {
  if (!categoriasPorNombre.has(producto.categoria)) {
    throw new Error(`El producto ${producto.codigoInterno} referencia una categoría inexistente: ${producto.categoria}`);
  }
  if (!marcasPorNombre.has(producto.marca)) {
    throw new Error(`El producto ${producto.codigoInterno} referencia una marca inexistente: ${producto.marca}`);
  }
  if (!['Disponible', 'Consultar en tienda'].includes(producto.disponibilidad)) {
    throw new Error(`Disponibilidad inválida en ${producto.codigoInterno}.`);
  }
  if (!Array.isArray(producto.descripcion) || !Array.isArray(producto.caracteristicas)) {
    throw new Error(`Descripción o características inválidas en ${producto.codigoInterno}.`);
  }
  if (producto.mostrarPrecio === false && producto.precio !== undefined && Number(producto.precio) < 0) {
    throw new Error(`Precio inválido en ${producto.codigoInterno}.`);
  }
}

console.log('Validación de JSON completada. Iniciando Strapi...');
const appContext = await compileStrapi();
console.log('Configuración compilada. Conectando a la base de datos...');
const strapi = await createStrapi(appContext).load();
console.log('Conexión lista. Importando registros...');
let cerrandoStrapi = false;
process.on('unhandledRejection', (error) => {
  if (cerrandoStrapi && error instanceof Error && error.message === 'aborted') {
    console.warn('Strapi canceló una adquisición pendiente del pool al cerrar; las escrituras ya habían finalizado.');
    return;
  }
  console.error('Error asíncrono no controlado durante la importación:', error);
  process.exitCode = 1;
});

async function upsertPublished(uid, key, value) {
  const [existing] = await strapi.documents(uid).findMany({
    filters: { [key]: value[key] },
    status: 'draft',
    limit: 1,
  });
  return existing
    ? strapi.documents(uid).update({ documentId: existing.documentId, data: value, status: 'published' })
    : strapi.documents(uid).create({ data: value, status: 'published' });
}

try {
  const categoriaIds = new Map();
  for (const categoria of categorias) {
    const saved = await upsertPublished('api::categoria.categoria', 'nombre', categoria);
    categoriaIds.set(categoria.nombre, saved.documentId);
  }

  const marcaIds = new Map();
  for (const marca of marcas) {
    const saved = await upsertPublished('api::marca.marca', 'nombre', marca);
    marcaIds.set(marca.nombre, saved.documentId);
  }

  let activos = 0;
  let inactivos = 0;
  let destacados = 0;
  for (const [index, producto] of productos.entries()) {
    const { categoria, marca, ...fields } = producto;
    await upsertPublished('api::producto.producto', 'codigoInterno', {
      ...fields,
      categoria: { connect: [categoriaIds.get(categoria)] },
      marca: { connect: [marcaIds.get(marca)] },
    });
    if (producto.activo) activos += 1;
    else inactivos += 1;
    if (producto.destacado) destacados += 1;
    if ((index + 1) % 100 === 0) console.log(`Productos procesados: ${index + 1}/${productos.length}`);
  }

  console.log(JSON.stringify({
    categorias: categorias.length,
    marcas: marcas.length,
    productos: productos.length,
    productosActivos: activos,
    productosInactivos: inactivos,
    destacados,
    publicadosEnStrapi: true,
    imagenes: 'No se modificaron; se asociarán cuando se entreguen los archivos.',
  }, null, 2));
} finally {
  cerrandoStrapi = true;
  await strapi.destroy();
}
