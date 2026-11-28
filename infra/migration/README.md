# Data migration (Moodle → new system)

Copies the data of the six modules from the Moodle 5.3.1 database of [`infra/`](../README.md) into the new system's PostgreSQL database, and checks the result. The mapping of every table, and what is left out and why, is in [MAPPING.md](MAPPING.md).

```
src/main/java/com/figlms/migration/
  Migrate.java       the command: one transaction, report, --dry-run, --expect-no-changes
  MoodleImport.java  the mapping, one method per entity
  Target.java        writes so that a second run changes nothing (mig_id_map, natural keys, compare before update)
  Verify.java        independent check: a fingerprint of every row on both sides, with its own SQL and the keep rules
  Settings.java, Db.java, Report.java
src/test/            MoodleImportTest on the real sample data (moodle-sample.sql) and the backend's Flyway schema, on H2
migrate.sh           runs the migration
verify.sh            the whole check against the running Moodle (below)
make-test-fixture.py writes src/test/resources/moodle-sample.sql from the running Moodle
```

## Requirements
Java 21 (the Maven wrapper downloads Maven), and for the live commands Docker with the Moodle stack of `infra/` running and its sample data loaded. On Windows use Git Bash or WSL for the scripts.

The Moodle database is published on `127.0.0.1:55434` (`MOODLE_DB_PORT`) by `infra/docker-compose.yml`. If the stack ran before this change, start it again once: `docker compose -f infra/docker-compose.yml up -d`.

## 1. Check everything in one command
```bash
./infra/migration/verify.sh
```
It starts a throwaway PostgreSQL and the new system on it (Flyway creates the schema and the sample data), then:
1. migrates the Moodle data,
2. runs the migration again with `--expect-no-changes`, which fails if it would add or update a single row,
3. runs `Verify`: per entity the number of rows on both sides, ten sample rows and every difference (also saved as `tests/golden-master/target/golden-master/migration.md`),
4. runs all golden master tests against the new system **with the migrated data**.

Result on the sample data (no row missing, none only in the new system):

| Entity | Moodle | New system | Same |
|---|---:|---:|---:|
| users | 8 | 8 | 8 |
| site administrators | 1 | 1 | 1 |
| course categories | 2 | 2 | 2 |
| courses | 3 | 3 | 3 |
| enrolment methods | 9 | 9 | 9 |
| user enrolments | 13 | 13 | 13 |
| role assignments | 13 | 13 | 13 |
| grade categories | 1 | 1 | 1 |
| grade items | 2 | 2 | 2 |
| grades | 3 | 3 | 3 |
| assignments | 1 | 1 | 1 |
| submissions | 4 | 4 | 4 |
| assignment grades | 3 | 3 | 3 |
| assignment overrides | 0 | 0 | 0 |
| assignment user flags | 0 | 0 | 0 |
| activity completions | 3 | 3 | 3 |
| completion criteria | 3 | 3 | 3 |
| completion aggregation | 0 | 0 | 0 |
| course completions | 4 | 4 | 4 |
| criterion marks | 0 | 0 | 0 |

The golden master tests then give the same 5/5 SAME as with the Flyway sample data.

## 2. Migrate into a database of your own
The new system's database must exist and have its schema, so start the backend on it once (Flyway). Then:
```bash
./infra/migration/migrate.sh --dry-run    # what would change; saves nothing
./infra/migration/migrate.sh              # migrate
./infra/migration/migrate.sh --expect-no-changes
(cd infra/migration && ./mvnw -q compile exec:java -Dexec.mainClass=com.figlms.migration.Verify)
```
Settings come from the environment or `infra/.env`:

| Variable | Default | |
|---|---|---|
| `MOODLE_DB_HOST`, `MOODLE_DB_PORT`, `MOODLE_DB_NAME` | `localhost`, `55434`, `moodle` | Moodle's database (read only) |
| `MOODLE_DB_USER`, `MOODLE_DB_PASSWORD` | `moodle`, – | the password is `MOODLE_DB_PASSWORD` of `infra/.env` |
| `MOODLE_DB_PREFIX` | `mdl_` | |
| `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | `localhost`, `FIG_DB_PORT` or `55435`, `fig`, `fig`, `FIG_DB_PASSWORD` | the new system's database, the same variables the backend reads; without them the `fig-db` service of `infra/docker-compose.yml` |

The report lists per entity how many rows were read, added, updated, unchanged and left out, with the reason for every left-out group. If the new schema rejects a row, the report counts it under the database's error message (for example the constraint it breaks), and **nothing** is saved.

## 3. Tests (no Moodle needed)
```bash
cd infra/migration && ./mvnw verify
```
`MoodleImportTest` migrates `src/test/resources/moodle-sample.sql` (Moodle 5.3.1 with the sample data, only the tables and columns the migration reads) into a database built by the backend's own Flyway scripts. Its 12 tests check that every kept row arrives with its values, also into a system without the Flyway sample data (where nothing can be adopted), that `Verify` notices differences, that a second run changes nothing, that two Moodle rows with the same natural key stay apart, that weights and aggregation of a weighted mean arrive, that a change in Moodle is carried over, that data only in the new system stays, what is left out, that a rejected row rolls everything back, and that a dry run saves nothing. CI runs it in the `migration` job.

When the sample data or the columns the migration reads change, write the fixture again (from the repository root, Moodle running): `python3 infra/migration/make-test-fixture.py`.

## Accounts after the migration
Passwords cannot be migrated (see MAPPING.md). The sample accounts keep logging in with `SAMPLE_USER_PASSWORD`. An account that exists only in Moodle arrives without a password and cannot log in. The new system has no password reset for such accounts yet (`PUT /api/identity/me/password` needs a login); this is follow-up work, and the sample data has no such account.
