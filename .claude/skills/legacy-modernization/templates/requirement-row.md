# Requirement row

Step S2. One row per rule in the module's requirement file. The last column is filled in by a person at gate G2.

| ID | Type | Priority | Description | Legacy source | Acceptance criteria | Owner | Decision (G2) |
|---|---|---|---|---|---|---|---|
| REQ-<MODULE>-<NN> | preserved / bug fix / new | Must / Should / Could | **<Short name>.** <What the system must do, in one paragraph; must / must not / may as in RFC 2119.> | <file and function in the pinned legacy version; for a bug fix the ticket; for a new rule the gap it fills> | 1. <observable result> 2. <…> Golden master: normal <…>, boundary <…>, invalid <…>, unauthorized <…>. (<test class>) | <owner> | <approved type, by whom, when> |

## Before the row is accepted
- [ ] The ID is unique and follows `REQ-<MODULE>-<NN>`.
- [ ] The description states behaviour, not implementation.
- [ ] Each acceptance criterion can be checked by a test with a yes/no result.
- [ ] A preserved rule names its four golden master scenarios ([template](golden-master-scenario.md)).
- [ ] A bug fix names the scenario that shows the bug in the legacy system.
- [ ] The rule appears in the traceability table, even with empty code and test cells.
