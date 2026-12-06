# Data mapping: <legacy system> → <new system>

Step S5. Every legacy table in scope appears once: mapped, or left out with a reason.

## Rules for all tables
- **The legacy database is only read.** The new database is written in one transaction.
- **Running it again changes nothing.** <How rows are found again: id map, natural keys.>
- **Nothing is deleted** in the new system by the import. <Or the rule you choose instead.>
- **Times, empty values, encodings.** <How legacy conventions (for example 0 for "not set") become new ones.>

## <Module>
| Legacy table / column | New table / column | Mapping |
|---|---|---|
| `<table>` | `<table>` | `<column>` → `<column>`; <conversion> |
| `<table>.<column>` | – | **Not migrated:** <reason> |
| `<table>` (<condition>) | – | Left out: <reason> |

## Verification
| Entity | Legacy query (own SQL) | New query | Compared as | Result of the last run |
|---|---|---|---|---|
| <entity> | <query> | <query> | multiset of fingerprints | identical / <differences> |

- [ ] A second run reported no changes.
- [ ] The golden master passed on the migrated data.
