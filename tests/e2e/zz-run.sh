#!/bin/bash
# zz-run.sh <part> <main> <lane> <group> <list,list>: every named window test of that group once, never stopping at a
# failure, the rounds' files twice more, then each file that failed again: as it is, on Infinitary's home and on main
PART="$1"; MAIN="$2"; LANE="$3"; GROUP="$4"; LISTS="$5"
Z="$RUNNER_TEMP/zz"; O="$RUNNER_TEMP/result"; mkdir -p "$O"; R="$O/$PART.txt"
if [ "$RUNNER_OS" = Linux ]; then on="scripts/on-screen.sh"; keep=(); limit() { timeout "$@"; }
else on=""; keep=(--grep-invert @mac-only --pass-with-no-tests); limit() { shift; "$@"; }; fi
if [ "$LANE" = desktop ]; then P=(--project=desktop); else P=(--project=styles --project=renderer --project=application); fi
paths() { local each=() l; IFS=, read -ra l <<< "$1"; for f in "${l[@]}"; do each+=("$Z/$f"); done; (IFS=,; echo "${each[*]}"); }
failing() { grep -haE "^ *(✘|x) " "$@" | grep -oE "[a-zA-Z0-9.-]+\.spec\.ts" | sort -u; }
brief() { grep -aE "^ *(✘|x) |^ +[0-9]+ (passed|failed|flaky|skipped|interrupted|did not run)" "$1" | cut -c1-230 | sort -u; }
once() { # once <name> <minutes> <file...>
  local name="$1" m="$2"; shift 2
  limit "${m}m" $on pnpm exec playwright test "$@" --no-deps --retries=0 --max-failures=0 --reporter=list "${P[@]}" "${keep[@]}" > "$O/$PART-$name.log" 2>&1
  echo "RESULT $PART $name: exit $?" | tee -a "$R"; brief "$O/$PART-$name.log" | tee -a "$R"
}
pnpm build > build.log 2>&1; code=$?; echo "RESULT $PART build: exit $code" | tee -a "$R"; [ $code = 0 ] || tail -30 build.log | tee -a "$R"; rm -f build.log
all="$(node "$Z/zz-pick.ts" "$(paths "$LISTS")" "$LANE" "$GROUP" 2>> "$R")"
[ -n "$all" ] || { echo "RESULT $PART: no files" | tee -a "$R"; exit 0; }
once "round 1" 80 $all
again="$(for f in $all; do grep -qxF "$(basename "$f")" "$Z/zz-rounds.txt" && echo "$f"; done)"
if [ -n "$again" ] && [ "$RUNNER_OS" = Linux ]; then once "round 2" 40 $again; once "round 3" 40 $again; fi
F="$(failing "$O/$PART-round "*.log)"
if [ -n "$F" ]; then
  S="$(for f in $F; do echo "tests/e2e/$f"; done)"
  grep -haE -A9 "^ *[0-9]+\) " "$O/$PART-round "*.log | grep -aE "^ *[0-9]+\) |Error:|Locator:|Expected|Received" | cut -c1-220 | sort -u | head -60 | tee -a "$R"
  once "failing files again" 40 $S
  for f in $F; do grep -qF "\"$f\"" tests/helpers/infinitaryStage.ts || F="$f" perl -pi -e 's|^(  // Journeys \(tests/e2e\)\.)|$1\n  "$ENV{F}",|' tests/helpers/infinitaryStage.ts; done
  once "failing files on Infinitary's home" 40 $S
  git checkout -q -f "$MAIN" && pnpm install --frozen-lockfile > /dev/null 2>&1; pnpm build > /dev/null 2>&1; echo "RESULT $PART main build: exit $?" | tee -a "$R"
  once "failing files on untouched main" 40 $S
fi
exit 0
