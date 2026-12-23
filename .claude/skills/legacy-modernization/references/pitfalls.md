# Pitfalls

Each of these happened in a real modernization that followed this method.

| What went wrong | Rule |
|---|---|
| The comparison accepted any non-2xx answer as "refused", so a crash passed | Match status and error code; have someone check that each scenario can fail |
| The migration check compared sets, not multisets, and could not fail on the sample data | Verify with separate queries that count duplicates; revert a fix and see the check go red |
| A role got a right it did not have in the legacy; only the golden master noticed | Copy the legacy permission matrix into a test |
| The new system crashed on a record the legacy creates lazily | Add sample data where optional records are missing |
| Numbers from script-driven usability runs were mixed with human runs | Record them separately, never in one average |
| AI log entries stayed "pending" for time and review defects | Fill the log in the same pull request; the reviewer checks it |
| Two code-quality targets were missed and noticed only at the end | Put every KPI that can be measured automatically into CI from the start |
| Nobody built one module by hand, so the gain from AI could not be stated | Decide at G1 whether that question matters; if it does, plan the manual module |
