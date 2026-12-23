# Golden master: same input, same answer

Send the same input to the running legacy system and to the new one, normalize both answers, compare.

## What to compare
1. **The answer:** accepted or refused, and the values in it.
2. **The data change:** rows created, changed or left alone.
3. **The access decision:** who may, who may not.

Internals are not compared. That is what leaves the new code free to be written differently.

## Four scenarios per preserved rule
| Scenario | Example for "a discount may be at most 30 %" |
|---|---|
| normal | 10 %: accepted, total reduced |
| boundary | exactly 30 %, and one step above: the limit itself is where rewrites go wrong (`>` or `>=`) |
| invalid | an invoice that does not exist: refused with the same error |
| unauthorized | a caller without the right: refused, nothing changed |

A **bug fix** gets a scenario that expects a *different* answer, and states both. A **new** rule has nothing to compare with: test its acceptance criteria.

## Normalize
Drop ids and timestamps, sort lists that have no defined order, replace ids by names, strip markup. Do it with the same function on both sides, and write down what was dropped: anything dropped is not checked.

Dates need a fixed clock. If the legacy has none, set the data relative to now (one hour before, one hour after).

## Isolate
Each scenario starts from the same data: a transaction that is rolled back, or a fresh copy of the database.

## Save the legacy answers
Commit the normalized legacy answers as snapshots. CI compares the new system with them, so it needs no legacy system, and the suite still works after the legacy is switched off. Keep one command that records them again from the live legacy.

## Check the check
- Break a rule on purpose in the new system and see the scenario go red. A scenario that cannot fail is a defect.
- Match a refusal by status **and** error code. "Any non-2xx" counts a crash as a refusal.
- Say what the suite does not cover. It proves the scenarios you wrote, nothing else, and it treats the legacy as right, bugs included.
