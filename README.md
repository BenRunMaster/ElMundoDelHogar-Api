# API de catálogo | El Mundo del Hogar

API del catálogo de la tienda, construida con Strapi 5.52.3 y TypeScript. El proyecto Strapi existente vive en la raíz del repositorio y usa PostgreSQL, según la configuración local ya existente.

## Superadministrador del panel y entrega del proyecto

El panel web tiene un único titular protegido. Strapi guarda el identificador estable de su cuenta en la base de datos (Core Store, clave `panel-owner-document-id`). La cuenta pertenece al rol `panel-admin`. La protección se aplica en el panel y sus rutas de API. El acceso técnico a Strapi, al servidor y a PostgreSQL se administra por separado.

### Entrega normal

1. En **Panel → Usuarios**, invitá al responsable con una dirección institucional y rol **Administrador**. En producción configurá SMTP y la dirección HTTPS de la web en `PANEL_RESET_PASSWORD_URL`. Mailpit sirve para pruebas locales.
2. El destinatario debe aceptar el enlace, crear su propia contraseña e iniciar sesión. Confirmá su identidad y dirección antes de continuar.
3. Desde la cuenta titular, abrí **⋮ → Transferir control** en la fila del nuevo administrador. Escribí su correo y confirmá. Los editores y las cuentas pendientes o deshabilitadas no pueden recibir el control.
4. El nuevo titular debe actualizar la página y comprobar la etiqueta **Superadministrador**. El anterior conserva acceso de administrador normal hasta que lo deshabiliten, lo eliminen o le cambien el rol.
5. Entregá por separado las cuentas técnicas de Strapi, alojamiento, base de datos y correo. Retirá los accesos salientes y rotá los secretos correspondientes. No compartas contraseñas personales.

### Primera configuración o recuperación técnica

En el servidor de la API, con la configuración de la base correcta y la versión actual compilada (`npm run build`), seleccioná una cuenta del panel activa y confirmada con rol Administrador. En una instalación vacía primero provisioná esa cuenta en Users & Permissions de Strapi con el rol del panel Admin. Usá el correo real en lugar del ejemplo.

```sh
npm run panel:owner -- responsable@example.com
```

Si ya existe otro titular, el comando se detiene. Para una pérdida de acceso, el operador autorizado del servidor puede reasignar el control tras verificar la identidad del destinatario y respaldar la base.

```sh
npm run panel:owner -- responsable@example.com --recover
```

Esta operación no cambia las contraseñas. Revisá y deshabilitá la cuenta anterior si corresponde. Evitá borrar o modificar directamente al titular en Strapi o PostgreSQL, ya que esos accesos técnicos están fuera de la protección del panel.

## Requisitos

- Node.js 20 a 26 (probado durante el desarrollo con Node 24).
- npm.
- PostgreSQL local con una base de datos y usuario configurados en `.env`.

## Arranque limpio en Windows PowerShell

Desde la carpeta del repositorio:

```powershell
npm ci
Copy-Item .env.example .env
```

Antes del primer arranque, reemplazá los valores `replace-me-*` de `.env` por los secretos y datos de conexión de tu PostgreSQL local. Podés generar cada secreto de Strapi con:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Usá dos valores separados por coma para `APP_KEYS`. No compartás ni subás `.env`. La base PostgreSQL la prepara el servicio local; `.env` y las cargas locales están ignorados por Git.

En esta instalación PostgreSQL corre en Docker Desktop y publica el puerto `5432:5432`. Iniciá ese contenedor antes de Strapi. Si clonás el repositorio, ajustá `DATABASE_NAME`, `DATABASE_USERNAME` y `DATABASE_PASSWORD` en `.env` para que coincidan con los valores configurados en tu contenedor; los valores del `.env.example` son solo una plantilla.

### Levantar Strapi

Con PostgreSQL en ejecución y desde la raíz del repositorio, iniciá el CMS con:

```powershell
npm run develop
```

Abrí <http://localhost:1337/admin>. La API queda en <http://localhost:1337/api>. En desarrollo, Swagger UI estará en <http://localhost:1337/documentation/v1.0.0> después de que Strapi genere la documentación al iniciar. En producción queda deshabilitado por defecto.

### Acceso al panel de administración

El correo de la cuenta administradora actual es `hector7chess@gmail.com`. La contraseña se definió al crear esa cuenta y no se guarda en este README, en `.env` ni en `.env.example`.

Si olvidás la contraseña, restablecela desde PowerShell en la raíz del proyecto. El comando solicita correo y contraseña nueva de forma interactiva:

```powershell
npm run strapi -- admin:reset-user-password
```

No guardés contraseñas en archivos versionados ni en el historial de comandos. Para producción, configurá una contraseña nueva y almacenala en un gestor de contraseñas.

## Modelos del catálogo

- **Categoría** (`api::categoria.categoria`, ruta de administración `/content-manager/collection-types/api::categoria.categoria`): `nombre`, `descripcion`, `icono` (texto opcional existente), `iconoImagen` (media opcional), `activo`.
- **Marca** (`api::marca.marca`): `nombre`, `descripcion`, `logo`, `activo`.
- **Producto** (`api::producto.producto`): `nombre`, `codigoInterno` (único), `descripcion` (Blocks), `caracteristicas` (componentes repetibles en su orden), `categoria`, `marca`, `precio`, `mostrarPrecio`, `disponibilidad`, `activo`, `destacado`, `imagenPrincipal`, `galeria`.

Cada producto tiene una categoría y una marca. `galeria` admite hasta cuatro imágenes adicionales. `disponibilidad` acepta exactamente `Disponible` o `Consultar en tienda`. La publicación de Strapi (Draft & Publish) es independiente de `activo` y de la disponibilidad comercial.

El contenido administrable vive en Strapi y PostgreSQL. El producto es el registro central del catálogo; categoría y marca son relaciones requeridas. Las características son componentes repetibles que conservan el orden configurado. Las imágenes se administran desde el Media Library nativo de Strapi.

También están disponibles los modelos **Promoción** (`titulo`, `descripcion`, `tipo`, `valor`, `imagen`, `fechaInicio`, `fechaFin`, `activo`), **Banner** (`titulo`, `descripcion`, `imagen`, `enlaceDestino`, `ordenVisualizacion`, `activo`) y **Sucursal** (`nombre`, `ciudad`, `telefono`, `direccion`, `diasAtencion`, `horaApertura`, `horaCierre`, `orden`, `imagen`, `latitud`, `longitud`, `activo`). Los tipos de promoción son `descuento`, `dos-por-uno`, `envio-gratis` y `especial`; el valor del descuento porcentual admite de 0 a 100, sin incluir 0. Los tres modelos usan Draft & Publish. Solo contenido publicado y activo aparece públicamente. Las promociones se muestran solo durante su vigencia en la zona horaria de El Salvador.

## Importar datos reales del catálogo

El importador carga categorías, marcas y productos desde tres arreglos JSON, resuelve las relaciones por nombre y publica los registros en Strapi. Es idempotente por nombre de categoría, nombre de marca y `codigoInterno`: se puede volver a ejecutar para actualizar los mismos registros sin duplicarlos. No elimina otros contenidos que ya existan.

Dejá PostgreSQL encendido y detené Strapi si lo tenés corriendo. Desde la raíz del repositorio, ejecutá el comando con las rutas a tus archivos:

```powershell
node scripts/import-catalog-json.mjs `
  'C:\Users\TU_USUARIO\Downloads\categorias.json' `
  'C:\Users\TU_USUARIO\Downloads\marcas.json' `
  'C:\Users\TU_USUARIO\Downloads\productos.json'
```

Los JSON recibidos contienen 56 categorías (26 activas), 62 marcas (28 activas) y 529 productos (63 activos y 8 destacados). Todos los productos tienen `mostrarPrecio=false`; por eso la API omite `precio`, incluso en los seis registros que sí incluyen un importe. Strapi publica las entradas, mientras que `activo` decide cuáles son visibles en el catálogo público. Las imágenes no se importan con estos archivos: se cargarán y asociarán después usando `codigoInterno`.

Al terminar, iniciá el CMS de nuevo con `npm run develop`. Podés comprobar el catálogo público en `GET /api/productos?populate[categoria]=true&populate[marca]=true`; la respuesta debe incluir únicamente los 63 productos activos. El importador muestra los totales procesados y valida relaciones, códigos duplicados y valores de disponibilidad antes de conectarse a la base.

### Cargar imágenes por código de producto

El importador de imágenes espera una carpeta con archivos JPG nombrados con el código interno; los sufijos `-2`, `-3`, etc. se interpretan como imágenes adicionales, salvo que el nombre completo ya sea un código de producto registrado. Extraé el ZIP y ejecutá:

```powershell
$destino = Join-Path $PWD '.tmp\imagenes-productos'
Expand-Archive -LiteralPath 'C:\Users\TU_USUARIO\Downloads\productos.zip' -DestinationPath $destino -Force
node scripts/import-product-images.mjs (Join-Path $destino 'productos')
```

El proceso sube las imágenes a la Media Library, usa el nombre del producto como texto alternativo, actualiza las relaciones y se puede repetir sin volver a subir archivos que ya existan con el mismo nombre. Para los productos actuales asoció 63 imágenes principales y tres de galería.

## Datos de ejemplo y comprobación

En una terminal, con Strapi en ejecución, cargá datos locales idempotentes:

```powershell
npm run seed:examples
```

El seed crea una categoría, una marca, un producto visible y destacado, un producto publicado con precio oculto, un borrador y un producto inactivo. Son registros ficticios, sin imágenes.

En otra terminal:

```powershell
npm run verify:catalog
```

El verificador hace solicitudes HTTP a la API local y comprueba publicación, estado activo, precio oculto, búsqueda, filtros combinados, resultados vacíos, destacados, orden y paginación. Se puede cambiar el host con `$env:CATALOG_API_URL` (por defecto `http://localhost:1337/api`).

## API pública para Josué

Los identificadores de ruta son los de Strapi 5: el detalle usa `documentId` (no el `id` numérico). Campos de respuesta están aplanados directamente dentro de `data`. Las respuestas REST incluyen `meta.pagination` en listados.

### Listado y detalle

```http
GET /api/productos
GET /api/productos/:documentId
```

Las lecturas públicas solo devuelven documentos publicados y `activo=true`. No hay rutas públicas de escritura; la edición se realiza desde el panel de administración autorizado. El servidor elimina `precio` de cada producto cuyo `mostrarPrecio` sea `false`, también al consultar el detalle o pedir campos explícitos.

Incluí relaciones y medios cuando los necesités con `populate`:

```http
GET /api/productos?populate[categoria]=true&populate[marca]=true&populate[imagenPrincipal]=true&populate[galeria]=true
```

### Búsqueda, filtros, destacados, orden y páginas

Strapi REST admite `filters`, `sort` y `pagination`; estos parámetros se pueden combinar. Para buscar nombre o código:

```http
GET /api/productos?filters[$or][0][nombre][$containsi]=micro&filters[$or][1][codigoInterno][$containsi]=micro
```

Filtros de relación usando los `documentId` de la categoría y marca:

```http
GET /api/productos?filters[categoria][documentId][$eq]=ID_CATEGORIA&filters[marca][documentId][$eq]=ID_MARCA
```

Destacados, orden por precio ascendente y paginación:

```http
GET /api/productos?filters[destacado][$eq]=true&sort=precio:asc&pagination[page]=1&pagination[pageSize]=12
```

Ejemplo copiable en PowerShell (reemplazá los IDs por los `documentId` de categoría y marca):

```powershell
$base = 'http://localhost:1337/api/productos'
Invoke-RestMethod -Uri $base
Invoke-RestMethod -Uri "$base?filters[`$or][0][nombre][`$containsi]=micro&filters[`$or][1][codigoInterno][`$containsi]=micro"
Invoke-RestMethod -Uri "$base?filters[categoria][documentId][`$eq]=ID_CATEGORIA&filters[marca][documentId][`$eq]=ID_MARCA&sort=nombre:asc&pagination[page]=1&pagination[pageSize]=12"
Invoke-RestMethod -Uri "$base?filters[destacado][`$eq]=true&sort=nombre:asc&pagination[page]=1&pagination[pageSize]=12"
```

Para consultar una ficha directamente:

```powershell
$producto = (Invoke-RestMethod -Uri "$base?filters[codigoInterno][`$eq]=DEMO-LIC-002").data[0]
Invoke-RestMethod -Uri "$base/$($producto.documentId)?populate=*"
```

La ficha del producto `DEMO-LIC-002` no incluye la propiedad `precio` en el JSON, aunque se solicite directamente.

### Búsqueda global del sitio

`GET /api/public/busqueda?q=...` busca por nombre o código interno de producto, y por nombre de categoría y marca. `q` debe tener entre 2 y 100 caracteres. `limite` es opcional (por defecto 5, máximo 20 por tipo). La respuesta agrupa hasta ese número de coincidencias en `data.productos`, `data.categorias` y `data.marcas`. Solo incluye contenido publicado y activo; `precio` se omite en los productos que no permiten mostrarlo.

```powershell
$api = 'http://localhost:1337/api'
Invoke-RestMethod -Uri "$api/public/busqueda?q=refrigeradora&limite=8"
```

La consulta compuesta de inicio está disponible en `GET /api/public/inicio` y devuelve banners, categorías, productos destacados, marcas, promociones vigentes y sucursales activas. Admite límites independientes: `limiteBanners`, `limiteCategorias`, `limiteProductos`, `limiteMarcas`, `limitePromociones` y `limiteSucursales` (enteros de 1 a 20).

## API interna de usuarios

Las rutas de administración requieren un JWT de una cuenta con rol `panel-admin`; las cuentas Editor reciben `403`.

- `GET /api/admin/usuarios`: listado, búsqueda y filtros.
- `POST /api/admin/usuarios`: crea un usuario; requiere `nombre`, `correo`, `contrasena` (mínimo 12 caracteres) y `rol` (`panel-admin` o `panel-editor`). `activo` es opcional y por defecto `true`; `permisos` también es opcional.
- `PUT /api/admin/usuarios/:id`: actualiza `nombre`, `correo`, `contrasena`, `rol`, `activo` o `permisos`. `:id` es el ID numérico de Users & Permissions, no `documentId`.

Para preparar el primer usuario `panel-admin`, ingresá al panel técnico de Strapi, abrí Content Manager > User y creá la cuenta con rol `Admin`. Después el administrador interno podrá gestionar las demás cuentas mediante estas rutas. El registro público continúa deshabilitado.

Parámetros opcionales: `q` busca por nombre de usuario o correo; `role` acepta `panel-admin` o `panel-editor`; `estado` acepta `activo` o `inactivo`; `page` y `pageSize` controlan la paginación (`pageSize` máximo 100).

```powershell
$token = 'JWT_DEVUELTO_POR_LOGIN'
$headers = @{ Authorization = "Bearer $token" }
Invoke-RestMethod -Uri 'http://localhost:1337/api/admin/usuarios?q=maria&role=panel-editor&estado=activo&page=1&pageSize=10' -Headers $headers
```

Los módulos de `permisos` son `productos`, `categorias`, `marcas`, `promociones`, `banners`, `sucursales`, `informacionNegocio` y `usuarios`; cada valor es booleano. En esta etapa son accesos por módulo, no acciones CRUD separadas. Editor no puede recibir el permiso `usuarios`. La política `global::permiso-modulo` ya protege las rutas internas de productos, categorías y marcas; ocultar controles en Next.js no reemplaza esa validación.

La respuesta incluye `id` numerico, `nombre`, `correo`, `rol`, `rolNombre`, `activo`, `confirmado`, `ultimoAcceso` y el mapa `permisos`. `ultimoAcceso` se actualiza despues de cada inicio de sesion exitoso. `meta.pagination` contiene los totales y `meta.resumen` los conteos generales. El usuario no puede cambiar su propio rol, permisos ni estado, y no se permite desactivar o degradar el último Admin activo.

## API del catálogo para el panel interno

Las rutas `/api/admin/...` requieren un JWT de Users & Permissions. Admin tiene acceso a los tres módulos; Editor necesita el permiso individual correspondiente (`productos`, `categorias` o `marcas`). Strapi rechaza con `403` tanto al usuario público sin permiso como al Editor sin autorización para el módulo. Estos permisos habilitan todas las operaciones del módulo, incluida la eliminación y publicación.

### Lecturas públicas de categorías y marcas

```http
GET /api/categorias
GET /api/categorias/:id
GET /api/marcas
GET /api/marcas/:id
```

Solo se devuelven elementos publicados y con `activo=true`. En las rutas de detalle, `:id` recibe el `documentId` de Strapi 5. Los listados aceptan los filtros, orden y paginación REST de Strapi.

### Administración de productos

```http
GET    /api/admin/productos
GET    /api/admin/productos/:documentId
POST   /api/admin/productos
PUT    /api/admin/productos/:documentId
DELETE /api/admin/productos/:documentId
POST   /api/admin/productos/:documentId/publicar
POST   /api/admin/productos/:documentId/despublicar
```

El listado admite `q` (nombre o código), `categoria` y `marca` (sus `documentId`), `activo`, `destacado`, `status`, `page`, `pageSize` y `sort`. El detalle incluye categoría, marca, imagen principal, galería y características. `pageSize` va de 1 a 100. Los campos de escritura son los del modelo Producto y las relaciones/media usan los formatos de Strapi.

### Administración de categorías y marcas

```http
GET    /api/admin/categorias
GET    /api/admin/categorias/:documentId
POST   /api/admin/categorias
PUT    /api/admin/categorias/:documentId
DELETE /api/admin/categorias/:documentId
POST   /api/admin/categorias/:documentId/publicar
POST   /api/admin/categorias/:documentId/despublicar

GET    /api/admin/marcas
GET    /api/admin/marcas/:documentId
POST   /api/admin/marcas
PUT    /api/admin/marcas/:documentId
DELETE /api/admin/marcas/:documentId
POST  /api/admin/marcas/:documentId/publicar
POST  /api/admin/marcas/:documentId/despublicar
```

Los listados admiten `q`, `activo`, `status`, `page`, `pageSize` y `sort`; también incluyen `cantidadProductos`. No se permite eliminar una categoría o marca que esté relacionada con productos: la API responde `409`, por lo que debe desactivarse si ya está en uso.

Para los tres recursos, `status=draft|published` selecciona la versión de lectura; por defecto es `draft`. Crear y actualizar siempre guardan un borrador. La publicación es explícita con la ruta `/publicar`; `/despublicar` devuelve el documento a borrador. El cuerpo puede enviarse con los campos en la raíz o dentro de `{ "data": { ... } }`.

Ejemplo con PowerShell:

```powershell
$token = 'JWT_DEVUELTO_POR_LOGIN'
$headers = @{ Authorization = "Bearer $token" }
$base = 'http://localhost:1337/api/admin'
Invoke-RestMethod -Uri "$base/productos?q=refrigeradora&activo=true&page=1&pageSize=10" -Headers $headers
Invoke-RestMethod -Uri "$base/categorias?status=draft" -Headers $headers
```

Las cargas se hacen como `multipart/form-data`, adjuntando el archivo en el campo `files`. Se admite una imagen por solicitud para categorías y marcas, y hasta cinco para productos (imagen principal más galería); cada archivo puede pesar hasta 10 MB. Se permiten imágenes y se rechazan otros tipos antes de guardarlos. La respuesta es la lista de medios creada por el plugin Upload de Strapi; usá el `id` numérico para relacionar cada medio en el siguiente `POST` o `PUT` del contenido.

```http
POST /api/admin/productos/media
POST /api/admin/categorias/media
POST /api/admin/marcas/media
```

Cada ruta requiere el mismo permiso del módulo al que pertenece. Ejemplo con `curl.exe` en PowerShell:

```powershell
$token = 'JWT_DEVUELTO_POR_LOGIN'
$headers = @{ Authorization = "Bearer $token" }
curl.exe -X POST 'http://localhost:1337/api/admin/productos/media' -H "Authorization: Bearer $token" -F 'files=@C:\imagenes\producto.jpg'
```

La política de seguridad del plugin también bloquea SVG. Para relacionar el medio devuelto, enviá su ID en el campo correspondiente, por ejemplo `imagenPrincipal: 42`, `galeria: [42, 43]` o `iconoImagen: 42`.

## APIs de promociones, banners y sucursales

Las lecturas públicas son:

```http
GET /api/promociones
GET /api/banners
GET /api/sucursales
GET /api/public/inicio
```

`/api/promociones` solo incluye promociones publicadas, activas y vigentes hoy en `America/El_Salvador`; permite solicitar `populate[imagen]=true`. `/api/banners` devuelve los banners publicados y activos en `ordenVisualizacion` ascendente. `/api/sucursales` devuelve sucursales publicadas y activas. `/api/public/inicio` entrega en una respuesta las listas `banners`, `categorias`, `productos`, `marcas`, `promociones` y `sucursales`; incluye productos destacados y limita el precio con la misma regla de privacidad que los endpoints del catálogo. Los límites opcionales son `limiteBanners`, `limiteCategorias`, `limiteProductos`, `limiteMarcas`, `limitePromociones` y `limiteSucursales` (enteros de 1 a 20).

Ejemplos:

```powershell
$api = 'http://localhost:1337/api'
Invoke-RestMethod -Uri "$api/public/inicio?limiteProductos=4&limiteBanners=3"
Invoke-RestMethod -Uri "$api/promociones?populate[imagen]=true"
Invoke-RestMethod -Uri "$api/banners?populate[imagen]=true"
Invoke-RestMethod -Uri "$api/sucursales"
```

La gestión requiere `Authorization: Bearer <JWT>` de una cuenta autenticada del panel interno. Admin puede operar todos los módulos; Editor necesita el permiso correspondiente (`promociones`, `banners` o `sucursales`). Para cada recurso hay listado, detalle por `documentId`, creación, edición, eliminación, publicación y despublicación bajo `/api/admin/<recurso>`. Los listados aceptan `q`, `activo`, `status=draft|published`, `page`, `pageSize` y `sort` según el recurso. Las escrituras aceptan campos en la raíz o dentro de `{ "data": { ... } }`; crear y editar guardan borradores y publicar es una acción explícita.

```http
GET    /api/admin/promociones
GET    /api/admin/promociones/:documentId
POST   /api/admin/promociones
PUT    /api/admin/promociones/:documentId
DELETE /api/admin/promociones/:documentId
POST   /api/admin/promociones/:documentId/publicar
POST   /api/admin/promociones/:documentId/despublicar

GET    /api/admin/banners
GET    /api/admin/banners/:documentId
POST   /api/admin/banners
PUT    /api/admin/banners/:documentId
DELETE /api/admin/banners/:documentId
POST   /api/admin/banners/:documentId/publicar
POST   /api/admin/banners/:documentId/despublicar

GET    /api/admin/sucursales
GET    /api/admin/sucursales/:documentId
POST   /api/admin/sucursales
PUT    /api/admin/sucursales/:documentId
DELETE /api/admin/sucursales/:documentId
POST   /api/admin/sucursales/:documentId/publicar
POST   /api/admin/sucursales/:documentId/despublicar
```

Las rutas `POST /api/admin/promociones/media`, `POST /api/admin/banners/media` y `POST /api/admin/sucursales/media` aceptan una imagen (`multipart/form-data`, campo `files`, máximo 10 MB). Para una sucursal, asociá el `id` del medio devuelto en el campo `imagen` al crear o actualizar: `POST /api/admin/sucursales` o `PUT /api/admin/sucursales/:documentId`, con cuerpo `{ "data": { "imagen": 123 } }`. Estas rutas requieren autenticación y permiso del módulo correspondiente. El banner exige imagen, destino y orden; el destino debe ser una ruta local o una URL HTTP/HTTPS. Las promociones requieren fechas `YYYY-MM-DD`, no permiten fin anterior al inicio y limitan el descuento porcentual a 100. Las sucursales requieren ciudad, teléfono y dirección; días y horas de atención son opcionales. Las rutas del API aceptan horas `HH:mm` o `HH:mm:ss` y las normalizan al formato de almacenamiento de Strapi. Latitud y longitud son opcionales pero deben enviarse juntas.

## Alcance actual y siguiente pendiente

Incluye el CMS Strapi nativo, APIs publicas del catalogo y de inicio, CRUD interno de productos, categorias, marcas, promociones, banners y sucursales; gestion de usuarios y de informacion institucional; recepcion de mensajes de contacto por correo; resumen del dashboard y actividad administrativa. No incluye el frontend Next.js, notificaciones ni dashboard visual personalizado. Queda pendiente probar en produccion la entrega de correo con el proveedor SMTP autorizado.

## Información del negocio y contacto

La información institucional se administra como un único registro (singleton) y se expone públicamente solo cuando está publicada:

```http
GET /api/negocio
```

Incluye `nombre`, `eslogan`, `descripcion`, `logo`, `telefono`, `correoContacto`, `direccion`, `horarioAtencion`, `whatsapp`, `redesSociales`, `textoPrincipal`, `textoSecundario` e `imagenInstitucional`. Los medios y redes sociales se obtienen poblados. Para administración, `GET /api/admin/negocio` lee el borrador, `PUT /api/admin/negocio` crea o actualiza el borrador y `POST /api/admin/negocio/publicar` lo publica. La carga de los dos medios usa `POST /api/admin/negocio/media` (`multipart/form-data`, campo `files`, hasta dos imágenes de 10 MB). Todas estas rutas requieren autenticación y permiso `informacionNegocio`.

El formulario público de contacto valida nombre, correo y mensaje, guarda la solicitud y la envía al `correoContacto` publicado en la información del negocio. Si no hay un negocio publicado, utiliza `CONTACT_INBOX_EMAIL`. Devuelve `202 Accepted` solo si el correo se envía correctamente; si falla SMTP, devuelve `503` y conserva el mensaje para que el equipo pueda recuperarlo desde el panel. El correo del visitante se usa como `Reply-To` para responder directamente. Se puede enviar JSON así:

```powershell
$api = 'http://localhost:1337/api'
$mensaje = @{ nombre = 'Ana López'; correo = 'ana@example.com'; mensaje = 'Quiero más información sobre un producto.' } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "$api/contacto" -ContentType 'application/json' -Body $mensaje
```

Se limita a cinco solicitudes por minuto por dirección IP en cada instancia y se incluye un campo trampa `website` para bots; un valor no vacío se descarta con respuesta genérica. Los mensajes se guardan con estado `nuevo`, sin exponerlos públicamente. Usuarios con permiso `informacionNegocio` pueden consultarlos mediante `GET /api/admin/contactos?q=ana&estado=nuevo&page=1&pageSize=20` y cambiar su estado con `PUT /api/admin/contactos/:id` enviando `{ "estado": "en-proceso" }` o `resuelto`. El límite actual es en memoria por proceso, por lo que en despliegues con varias instancias deberá reemplazarse por un limitador compartido. Configura `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_IGNORE_TLS`, `SMTP_USERNAME` y `SMTP_PASSWORD` para el proveedor de correo; `CONTACT_INBOX_EMAIL` es el destino alternativo si aún no hay un correo de contacto publicado.

## Dashboard y actividad administrativa

Las dos rutas requieren una sesión de una cuenta `panel-admin` o `panel-editor`:

```http
GET /api/admin/dashboard/resumen
GET /api/admin/dashboard/actividad?page=1&pageSize=10
```

`resumen` devuelve conteos de productos, categorías, marcas, promociones, banners y sucursales publicados y activos; las promociones además deben estar dentro de vigencia en `America/El_Salvador`. También incluye `usuariosActivos` (cuentas internas no bloqueadas). `actividad` devuelve la actividad más reciente con `meta.pagination`; acepta `q`, `modulo` y `accion` para filtrar.

El middleware registra operaciones administrativas exitosas de creación, actualización, eliminación, publicación, despublicación y carga de imágenes. Cada evento incluye `usuarioId`, `nombreUsuario`, `accion`, `modulo`, `recursoId` cuando aplica, `resumen`, `metodo`, `ruta` y `createdAt`. No guarda el cuerpo de la solicitud ni información de contraseñas o correos del formulario de contacto.

Ejemplo PowerShell:

```powershell
$token = 'JWT_DEVUELTO_POR_LOGIN'
$headers = @{ Authorization = "Bearer $token" }
$api = 'http://localhost:1337/api/admin/dashboard'
Invoke-RestMethod -Uri "$api/resumen" -Headers $headers
Invoke-RestMethod -Uri "$api/actividad?page=1&pageSize=10&modulo=productos" -Headers $headers
```


## Ultimo acceso y correo de recuperacion

El listado interno de usuarios devuelve `ultimoAcceso` en ISO 8601; se actualiza solo cuando el login `POST /api/auth/local` responde correctamente. Strapi usa el proveedor Nodemailer. En desarrollo, configura Mailpit en `localhost:1025` (la interfaz web suele estar en `http://localhost:8025`) o completa `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_IGNORE_TLS`, `SMTP_USERNAME` y `SMTP_PASSWORD` en `.env`. En produccion usa credenciales SMTP del proveedor autorizado; nunca las guardes en archivos versionados. `EMAIL_DEFAULT_FROM` y `EMAIL_DEFAULT_REPLY_TO` definen remitente y respuestas.

El endpoint `POST /api/auth/forgot-password` responde de forma generica para no revelar si la cuenta existe. Para comprobar el envio real, hace falta que el servidor SMTP este activo y que la cuenta interna de prueba pueda recibir el correo. El token de recuperacion se usa luego en `POST /api/auth/reset-password`.
## Carga inicial de sucursales

Las cinco sucursales con sus fotos se cargan en el orden acordado mediante:

```powershell
npm run seed:branches
```

El proceso reutiliza registros y archivos existentes, publica las sucursales activas y las ordena con el campo `orden`. Las fotos fuente están en `data/sucursales/`. Los horarios y coordenadas quedan vacíos hasta que la tienda los confirme. La consulta pública devuelve la foto con `populate[imagen]=true`.
