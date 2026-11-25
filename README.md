# NewDrive

Clon simplificado de Google Drive desarrollado para el **Taller 2** de Cloud Computing. El objetivo es que varios usuarios puedan subir, organizar, descargar y compartir archivos, usando un bucket S3 simulado con LocalStack y una cola para procesar las cargas.

## Requerimientos del taller

### Funcionales

1. Subir uno o varios archivos: imágenes (`.png`, `.jpeg`, `.jpg`, `.raw`, `.webp`), audio, video y documentos (`.docx`, `.pptx`, `.pdf`, etc.).
2. Soportar arrastrar y soltar (*drag & drop*).
3. Crear directorios (carpetas).
4. Soportar multiusuario.
5. Poder cancelar la carga de un archivo mientras se sube.
6. Descargar archivos individuales.
7. Configurar acceso de **solo lectura** o **edición** (editar implica eliminar o renombrar) en archivos y carpetas.
8. Compartir internamente mediante un nombre de usuario único.
9. Backend con la tecnología que el equipo justifique; frontend con React.

## Stack tecnológico

| Capa | Tecnología |
|---|---|
| Frontend | React + Vite + TypeScript |
| Backend | Node.js + Express + TypeScript |
| Base de datos | PostgreSQL |
| Cola y almacenamiento | SQS y S3 sobre LocalStack |
| Contenedores | Docker Compose |

| Servicio | Función |
|---|---|
| `frontend` | Aplicación React servida por Vite; reenvía `/api` a la API. |
| `api` | API REST en Express. |
| `worker` | Consume SQS, sube archivos temporales a S3 y actualiza su estado. |
| `postgres` | Base de datos relacional. |
| `localstack` | Emula S3 (almacenamiento) y SQS (cola) de AWS. |
| volumen `uploads` | Carpeta temporal compartida entre `api` y `worker`. |

### Autenticación

La API ofrece registro e inicio de sesión con nombre de usuario:

| Método | Endpoint | Respuesta |
|---|---|---|
| `POST` | `/api/auth/register` | `201` con `{ "user": { "id", "username" } }`; `409` si el nombre ya existe. |
| `POST` | `/api/auth/login` | `200` con `{ "token", "expiresIn": 3600 }`; `401` si las credenciales no son válidas. |

Ambos endpoints reciben `{ "username": "...", "password": "..." }`. Las contraseñas se guardan usando bcrypt; los JWT expiran después de una hora. Configura `JWT_SECRET` con un valor secreto y único fuera del entorno local.

Después de crear las tablas, la API ejecuta `backend/src/seed.ts`. Inserta las cuentas `demo-ana` (`DemoAna123!`) y `demo-luis` (`DemoLuis123!`), además de carpetas de ejemplo; las contraseñas se guardan con bcrypt. La carga es idempotente y el backend registra `Datos de prueba cargados correctamente.` al finalizar.

La base PostgreSQL conserva su volumen entre reinicios. Para borrar todos los datos de prueba y empezar desde cero, ejecuta `docker compose down -v` y luego `docker compose up --build`; esto elimina todo el contenido de la base y del volumen de subidas.

## Arquitectura del software

### Backend

Cada capa solo se comunica con la inmediatamente inferior.

```mermaid
flowchart TB
    R[routes] --> C[controllers]
    C --> S[services]
    S --> RP[repositories]
    RP --> DB[(PostgreSQL)]
```

| Carpeta | Responsabilidad |
|---|---|
| `config/` | Variables de entorno y conexiones (PostgreSQL, S3, SQS). |
| `routes/` | Declaración de endpoints. |
| `middlewares/` | Autenticación, permisos, subida de archivos y manejo de errores. |
| `controllers/` | Capa HTTP: validan la petición y responden. |
| `services/` | Lógica de negocio. |
| `repositories/` | Única capa que ejecuta SQL. |
| `workers/` | Consumidor de la cola. |
| `types/`, `utils/` | Tipos de dominio y utilidades. |

### Frontend

| Carpeta | Responsabilidad |
|---|---|
| `pages/` | Pantallas completas. |
| `components/` | Componentes de presentación. |
| `hooks/` | Estado y lógica de pantalla. |
| `services/` | Llamadas a la API. |
| `context/` | Contextos globales (sesión). |
| `types/`, `utils/` | Tipos compartidos y utilidades. |

## Contenedores

| Contenedor | Imagen base | Puerto |
|---|---|---|
| `frontend` | `node:22-slim` | 5173 |
| `api` | `node:22-slim` | 4000 |
| `worker` | `node:22-slim` (mismo Dockerfile que `api`) | — |
| `postgres` | `postgres:16` | interno |
| `localstack` | `localstack/localstack:3` | 4566 |

## Ejecución

Requisitos: Docker (o Podman) con Compose.

```bash
docker compose up --build
```

| Servicio | URL |
|---|---|
| Aplicación | http://localhost:5173 |
| API (healthcheck) | http://localhost:4000/api/health |
| LocalStack | http://localhost:4566 |

Para detener los servicios y borrar los datos:

```bash
docker compose down -v
```

Para ejecutar las pruebas de autenticación:

```bash
cd backend
npm test
```

## Uso del taller

Abre http://localhost:5173 e inicia sesión con `demo-ana` / `DemoAna123!`
o `demo-luis` / `DemoLuis123!`. También puedes registrar otras cuentas.

- **Mis archivos** permite navegar carpetas, crear directorios y seleccionar varios archivos o arrastrarlos a la pantalla.
- Puedes arrastrar un archivo listo a una carpeta para moverlo. El archivo y la carpeta deben pertenecer al mismo propietario y debes tener permiso de edición.
- Cada archivo admite hasta 500 MiB. La lista de cargas muestra el progreso y permite cancelar durante la transferencia o mientras el worker lo procesa.
- Una vez listo, puedes descargar el archivo, renombrarlo o eliminarlo. Eliminar una carpeta elimina también su contenido.
- **Compartir** busca el nombre de usuario exacto y permite dar lectura o edición, cambiar el permiso y quitar el acceso. Solo el propietario administra los accesos.
- **Compartidos conmigo** muestra los elementos recibidos. Los permisos de una carpeta se heredan en sus descendientes; edición permite crear contenido, renombrar y eliminar. El contenido creado dentro de una carpeta compartida pertenece al dueño de esa carpeta.

La transferencia usa dos pasos: la API reserva un nodo pendiente y recibe su contenido en el volumen temporal; luego publica un mensaje en SQS. El worker sube los bytes a S3 y cambia el nodo a `ready`. La cancelación elimina lógicamente el nodo y borra su objeto de S3; el worker descarta mensajes de nodos eliminados y limpia los temporales. Si S3 falla, se reintenta hasta tres veces antes de marcar la carga como `error`.

### API de archivos

Todas estas rutas requieren `Authorization: Bearer <token>`.

| Método | Ruta | Uso |
|---|---|---|
| GET | `/api/drive?parentId=ID` | Lista una carpeta; sin parentId, lista la raíz propia. |
| GET | `/api/drive?shared=true` | Elementos compartidos directamente con el usuario. |
| POST | `/api/drive` | Crea `{name, type: "folder" o "file", parentId: null o ID}`. |
| GET | `/api/drive/:id` | Consulta metadatos y estado. |
| PUT | `/api/drive/:id/content` | Envía un archivo como multipart, campo `file`; responde 202. |
| GET | `/api/drive/:id/download` | Descarga el contenido listo desde S3. |
| PATCH | `/api/drive/:id` | Renombra con `{name}`. |
| PATCH | `/api/drive/:id/move` | Mueve un archivo a una carpeta editable del mismo propietario con `{parentId}`. |
| DELETE | `/api/drive/:id` | Elimina o cancela el elemento y sus descendientes. |
| GET | `/api/drive/:id/shares` | Lista accesos directos y heredados para el propietario. |
| PUT | `/api/drive/:id/shares` | Comparte o cambia acceso con `{username, role: "read" o "edit"}`. |
| DELETE | `/api/drive/:id/shares/:username` | Revoca un acceso directo. |

La ruta previa `POST /api/nodes` se conserva por compatibilidad. La interfaz usa `/api/drive` para el flujo completo.

### Verificación con Docker

```bash
docker compose up -d --build --wait
docker compose exec -T api npm run typecheck
docker compose exec -T api npm test -- --runInBand
docker compose exec -T frontend npm run build
docker compose exec -T frontend npm run lint
node scripts/smoke.mjs
```

La prueba de integración necesita Node.js 22 o superior en el host y los contenedores listos. Usa las dos cuentas demo y limpia sus propios datos de prueba. Comprueba almacenamiento real en S3, cola, descarga de bytes, aislamiento entre usuarios, permisos heredados, edición, revocación, nombres duplicados y cancelación durante una transferencia HTTP abierta.

Para detener sin borrar los volúmenes: `docker compose down`. El comando `docker compose down -v` elimina los datos de los volúmenes.

La imagen comunitaria de LocalStack usada aquí mantiene S3 y SQS en memoria: reiniciarla pierde los objetos y los mensajes, aunque PostgreSQL conserve sus metadatos. Para la demostración, mantén LocalStack encendido; si quieres reiniciar todo desde cero, usa `docker compose down -v` (elimina los datos) y vuelve a levantar el proyecto.
