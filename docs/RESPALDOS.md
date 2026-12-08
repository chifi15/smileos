# Respaldos de la base de datos

**Situación:** la base de datos de producción está en Supabase, plan **gratis**. En ese plan Supabase **no hace
respaldos automáticos** (solo Pro, Team y Enterprise los incluyen). Por eso este proyecto trae su propio
respaldo: `.github/workflows/db-backup.yml`.

## Qué hace cada día (02:17 hora de Nicaragua)
1. Descarga toda la base (`pg_dump`, esquema `public`).
2. La **cifra** con AES-256 (`gpg`) usando `BACKUP_PASSPHRASE`.
3. **Prueba la restauración**: carga el respaldo en una base vacía y compara tabla por tabla contra la original.
   Si algo no coincide, el trabajo falla y GitHub te manda un correo.
4. Guarda el archivo cifrado 30 días como artefacto de GitHub y, si configuraste almacenamiento S3/R2, también ahí (60 días).

> Este repositorio es **público**: nunca subas respaldos sin cifrar a él, ni los pongas en `main`/`master`.
> El archivo guardado en GitHub solo se puede abrir con la contraseña.

## Configuración (una sola vez)
En GitHub: **Settings → Secrets and variables → Actions → New repository secret**.

| Secreto | Qué poner |
|---|---|
| `BACKUP_DATABASE_URL` | Supabase → **Connect** → **Session pooler** (puerto 5432). Usa esa y no la "Direct connection": la directa es solo IPv6 y GitHub no la alcanza. |
| `BACKUP_PASSPHRASE` | Una contraseña larga y aleatoria. **Guárdala también en tu gestor de contraseñas**: sin ella los respaldos no se pueden abrir. |
| `BACKUP_S3_ENDPOINT`, `BACKUP_S3_BUCKET`, `BACKUP_S3_ACCESS_KEY`, `BACKUP_S3_SECRET_KEY` | *Opcionales.* Un bucket S3/Cloudflare R2 **distinto** al de las fotos, para tener una copia fuera de GitHub. |

Luego, en la pestaña **Actions → Respaldo diario de la base de datos → Run workflow** para correrlo ya y confirmar que sale en verde.

## Cómo restaurar (si pasa un desastre)
1. Descarga el `.dump.gpg` más reciente (Actions → ejecución → *Artifacts*, o tu bucket).
2. Descífralo:
   ```bash
   gpg --output smileos.dump --decrypt respaldo.dump.gpg      # te pide BACKUP_PASSPHRASE
   ```
3. Crea un proyecto nuevo y vacío en Supabase (o usa el mismo si solo quieres volver atrás) y copia su URI de conexión.
4. Restaura:
   ```bash
   pg_restore --no-owner --no-privileges --clean --if-exists --dbname "URI_DE_LA_BASE" smileos.dump
   ```
   Avisos como `schema "public" already exists` son normales.
5. Si es un proyecto nuevo, cambia `DATABASE_URL` en Render (servicio `smileos-backend`) por la nueva URI
   (con prefijo `postgresql+asyncpg://`) y vuelve a desplegar.
6. Entra a la app y revisa pacientes y finanzas.

Las **fotos** de pacientes no están en la base de datos: viven en el almacenamiento S3/R2 (`S3_BUCKET_NAME`) y
no entran en este respaldo. Si importan, activa el versionado en ese bucket o haz copias aparte.

## Respaldo manual rápido
```bash
BACKUP_DATABASE_URL="postgresql://..." BACKUP_PASSPHRASE="..." ./scripts/backup_db.sh
```

## Cuando haya ingresos
Pasar el proyecto de Supabase a **Pro** (≈ 25 USD/mes) agrega respaldos diarios propios con 7 días de historial y
restauración desde el panel; el *Point-in-Time Recovery* (restaurar a un minuto exacto) es un complemento
aparte y mucho más caro. Aun así conviene dejar este respaldo cifrado como segunda copia.
