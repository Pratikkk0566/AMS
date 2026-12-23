# Manual Organization ID and Tenant Database Naming

When a Super Admin creates a new organization, the required `organizationId` is normalized to lowercase and validated against `^[a-z][a-z0-9_]{2,39}$`. For example, `SVPCET` is stored as `svpcet`.

For newly registered organizations, AMS stores the same value in both `college_registry.college_id` and `college_registry.database_name`, then creates a MySQL database with that exact name. The login/JWT tenant claim remains `collegeId`, and `apiHeader.js` sends it through the existing `collegeid` HTTP header. The backend routes that value through the central registry; the header is not accepted as proof of identity by itself.

Existing organizations retain their current IDs and database mappings. The backend continues to allow deletion of legacy databases with the previous `_db` suffix, while new tenant databases use the manually entered ID without a suffix.

The Super Admin form checks availability through `GET /platform/org/availability/{organizationId}`. Registration validates uniqueness again on the server and checks both the central registry and the physical MySQL schema namespace before creating a database.

## Local setup after extracting the updated source

Frontend:

```powershell
cd "ams system\AMS"
npm ci
npm run dev
```

Backend (from the directory containing `pom.xml`):

```powershell
mvn clean test
mvn spring-boot:run
```

The repository archive intentionally excludes `node_modules`, generated `dist` output, Maven `target` output, and local `.env` files. Reinstall dependencies and configure your local environment using `.env.example` before running it.
