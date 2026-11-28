# Design notes: Files

Implementation decisions, data model and background for the `files` module. The requirements themselves are in [the SRS module file](../srs/modules/files.md); this file explains how the new system meets them and may change without changing a requirement.

## Data model

| Table | Purpose | Moodle table | Key columns |
| --- | --- | --- | --- |
| `fil_file` | One record per stored file | `files` | `component`, `area`, `item_id`, `filename` (unique together), `content_hash` (SHA-256, indexed), `size_bytes`, `mimetype`, `user_id → idn_user`, `time_created` |

Moodle also stores a `contextid` and a `filepath` per file. The new system leaves both out: the owning component knows its context (for example the submission knows its course), and no module needs folders inside an area yet.

## API

| Call | Who | Result |
| --- | --- | --- |
| `GET /api/files/{id}` | logged in, allowed by the owning component | the file as an attachment; 404 `FILE_NOT_FOUND` otherwise |
| `FileStore` (Java API) | other modules | `store`, `list`, `find`, `open`, `delete`, `deleteArea`, `copyArea`, `maxUploadBytes` |
| `FileAccessPolicy` (Java SPI) | the module that owns a component | `canRead(file, username)`; implemented by `assignment` for submission files |
