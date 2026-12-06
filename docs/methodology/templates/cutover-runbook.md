# Cutover runbook: <legacy system> → <new system>

Step S8. Rehearse on a copy first; run for real only after the rehearsal passed and the customer gave "go".

| | |
|---|---|
| Date and window | <date, start, end> |
| Cutover lead | <name> |
| Go/no-go decision by | <customer name> |
| Rollback deadline | <time after which rollback is no longer possible> |

## 1. Before
- [ ] Rehearsal report attached; every check below passed in it.
- [ ] Users told about the window and the changed flows.
- [ ] Backups of the legacy database and files taken and restore tested.
- [ ] New system deployed, configured, empty or with reference data only.

## 2. Freeze
- [ ] Legacy system set to read-only / maintenance mode at <time>.
- [ ] Last legacy change recorded (row counts, latest timestamps).

## 3. Migrate and verify
| # | Command | Expected | Actual | By |
|---|---|---|---|---|
| 1 | `<migrate>` | report, no rejected rows | | |
| 2 | `<verify>` | every entity identical | | |
| 3 | `<migrate> --expect-no-changes` | no changes | | |
| 4 | `<golden master on migrated data>` | all same | | |
| 5 | `<smoke tests>` | all pass | | |

## 4. Switch
- [ ] DNS / proxy / links point to the new system.
- [ ] Logins of one user per role checked by hand.
- [ ] Monitoring and error logs watched for <duration>.

## 5. Go / no-go
- [ ] All checks above passed → **go**: legacy stays read-only until <acceptance date>, then archived.
- [ ] A check failed → **rollback**: switch back, lift read-only on legacy, record the cause.

## 6. After
- [ ] Open defects listed with owners.
- [ ] Lessons written into the method ([README §7](../README.md#7-problems-met-in-the-pilot-and-the-rule-they-led-to)).
