#!/bin/bash
# zz-race.sh <leg>: the failed browser test 40 times on this version, then what its page holds at the moment it reads
O="$RUNNER_TEMP/result"; mkdir -p "$O"; R="$O/race-$1.txt"; F=tests/browser/card-address-links.test.ts; bad=0
for n in $(seq 40); do pnpm exec vitest run --project browser $F > "$O/race-$1-$n.log" 2>&1 || { bad=$((bad+1)); grep -aE "Assertion|❯ tests/browser|test.ts:" "$O/race-$1-$n.log" | cut -c1-200 | head -4 >> "$R"; }; [ $SECONDS -lt 2400 ] || break; done
echo "RESULT race-$1: $bad of $n runs failed" | tee -a "$R"
{ sed '/^test("a card body/,$d' $F; cat "$RUNNER_TEMP/zz/zz-race.test.ts.txt"; } > tests/browser/zz-race.test.ts
pnpm exec vitest run --project browser tests/browser/zz-race.test.ts > "$O/race-$1-moment.log" 2>&1; echo "RESULT race-$1 moment: exit $?" | tee -a "$R"
grep -aoE "ZZ .*" "$O/race-$1-moment.log" | sort | uniq -c | tee -a "$R"; tail -15 "$O/race-$1-moment.log"
exit 0
