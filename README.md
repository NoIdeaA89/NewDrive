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
| `worker` | Proceso independiente que consumirá la cola de subidas. |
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
| `worker` | `node:24-alpine` (misma imagen que `api`) | — |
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
