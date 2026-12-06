# KPI: <ID> <name>

Steps S2 (baseline and target, before development) and S7 (measurement on the new system).

| | |
|---|---|
| Category | maintainability / security / performance / usability |
| Unit | <unit> |
| Owner | <name> |
| Method | <tool, script, version; what exactly is counted or timed> |
| Conditions | <machine, data set, load, number of runs, warm-up> |
| Legacy baseline | <value>, measured <date> on <version> |
| Target | <value>, decided <date>, because <reason> |
| New system | <value>, measured <date>, met / missed |

## How to repeat it
```bash
<commands>
```

## Raw results
<link to the committed files>

## Discussion
- **Cause:** <which architectural or implementation change explains the difference>
- **Limits:** <what the measurement does not show: assisted instead of human, sample size, one machine>
- **Decision on a miss:** <fix / accept with reason / re-scope>
