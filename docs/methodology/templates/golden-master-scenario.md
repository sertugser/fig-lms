# Golden master scenarios: REQ-<MODULE>-<NN>

Step S6. Four scenarios per preserved rule. The same input goes to the running legacy system and to the new system; the normalized results must be equal.

| | |
|---|---|
| Rule | REQ-<MODULE>-<NN> <short name> |
| Sample data used | <users, courses, records the scenarios rely on> |
| Normalization | <fields removed (ids, timestamps, markup), how lists are sorted, how names replace ids> |

| Scenario | Caller | Input | Expected result (both systems) | Data change checked | Access decision checked |
|---|---|---|---|---|---|
| normal | <user and role> | <call> | <result> | <rows created or changed> | allowed |
| boundary | <user and role> | <value at the limit> | <result> | <…> | allowed |
| invalid | <user and role> | <bad input> | refused: <status and error code> | nothing changed | allowed, input refused |
| unauthorized | <user without the right> | <call> | refused: <status and error code> | nothing changed | denied |

## Bug fix variant
| Scenario | Legacy result (the bug) | New system result (the fix) |
|---|---|---|
| <reproduction> | <wrong result> | <right result> |

## Checks
- [ ] A refusal is matched by status and error code, never "any non-2xx".
- [ ] The legacy side runs in a transaction that is rolled back, or on a fresh copy, so scenarios do not affect each other.
- [ ] The snapshot of the legacy result is committed.
- [ ] The scenario was seen to fail once (rule broken on purpose, or comparison reviewed).
