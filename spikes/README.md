# Spikes

Disposable design harnesses that an accepted spike work item produced. Nothing here ships in the
package (`package.json` `files` excludes it), nothing here is installed into a consumer, and
nothing here is a gate. A harness exists to test a contract on fixtures and on this repository
before anyone promises it; the spike's decision record says whether the contract goes anywhere.

| Directory | Item | What it tests |
| --- | --- | --- |
| [`WI-101/`](WI-101/) | [WI-101](../docs/backlog/archive/WI-101-operator-workflow-extensions.md) | Declared work relationships and explicit session references (Pilot A); validation routing from one declaration (Pilot B). Fixtures in [`test/wi-101-pilots.test.js`](../test/wi-101-pilots.test.js); scenarios via `spikes/WI-101/scenarios.mjs` |

A harness may be deleted once its item is closed and its decision recorded; the evidence lives in
the dated design document the item names, not here.
