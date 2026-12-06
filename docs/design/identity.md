# Design notes: Identity & access

Implementation decisions, data model and background for the `identity` module. The requirements themselves are in [the SRS module file](../srs/modules/identity.md); this file explains how the new system meets them and may change without changing a requirement.

## Decisions in the new system

- **Accounts live in the database** (`idn_user`); login works with HTTP Basic (for tools and the golden master) and with `POST /api/identity/login`, which opens a session. Every failure answers 401 `INVALID_LOGIN` "Invalid login, please try again", so the answer does not tell whether the user exists.
- **Settings are the KPI targets** (`fig.identity.*`): lockout after 5 failures within 15 minutes for 15 minutes (REQ-IDN-06, Moodle's algorithm with a non-zero threshold), session timeout 2 hours (REQ-IDN-07), password at least 12 characters with a digit, a lower-case letter, an upper-case letter and a non-alphanumeric character.
- **Sample accounts** are seeded without a password and get `SAMPLE_USER_PASSWORD` at startup; with the variable empty nobody can log in as them.
- **Roles** are the four Moodle archetypes `student`, `teacher`, `editingteacher`, `manager`; capabilities are a fixed table mirroring Moodle's `access.php` defaults (`identity.api.Capability`). Role overrides per context are not implemented.

## Data model

Table and column names are from Moodle 5.3.1 [`lib/db/install.xml`](https://github.com/moodle/moodle/blob/v5.3.1/public/lib/db/install.xml).

| Table | Identity/access fields | Purpose |
|---|---|---|
| `user` | `id`, `auth`, `username`, `password`, `confirmed`, `suspended`, `deleted`, `mnethostid` | Local or external account identity and login state. |
| `role` | `id`, `shortname`, `name`, `archetype` | Role definitions, including `student`, `editingteacher`, and `manager`. |
| `context` | `id`, `contextlevel`, `instanceid`, `path`, `depth` | System, category, course, and activity scope; parent paths support inherited access checks. |
| `role_assignments` | `roleid`, `contextid`, `userid`, `component`, `itemid` | Assigns a role to a user at a context, optionally on behalf of an enrolment/authentication plugin. |
| `role_capabilities` | `contextid`, `roleid`, `capability`, `permission` | Stores context-specific capability overrides (`CAP_ALLOW`, `CAP_PREVENT`, or `CAP_PROHIBIT`). |
