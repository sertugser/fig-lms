# Legacy analysis: <module name>

Step S2. One file per module. Fill it in from the source code **and** the running legacy system.

| | |
|---|---|
| Legacy system and version | <name, version, tag or commit> |
| Module owner | <name> |
| Analysed on | <date> |
| Flows in scope | <user flows, one line each> |
| Out of scope | <features of this module that are not rebuilt, with the reason> |

## 1. Entry points
| Entry point (URL, API call, job) | What it does | Legacy source (file, function) |
|---|---|---|
| | | |

## 2. Data
| Legacy table | Columns read | Columns written | Notes (keys, constraints the legacy checks only in code) |
|---|---|---|---|
| | | | |

## 3. Permissions
| Action | Who may | Who may not | Legacy check (capability, role, file and line) |
|---|---|---|---|
| | | | |

## 4. Rules
One line per rule; each becomes a requirement row ([template](requirement-row.md)).

| Rule | Type (preserved / bug fix / new / dropped) | Confirmed on the running system? | Legacy source |
|---|---|---|---|
| | | yes / no: <how> | |

## 5. Dependencies and integrations
| Depends on / used by | What crosses the boundary | Kept, replaced by a stub, or out of scope |
|---|---|---|
| | | |

## 6. Known bugs and oddities
| Bug or ticket | Reproduced? (steps) | Decision |
|---|---|---|
| | | |

## 7. Open questions
- <question>, <who decides>, <by when>
