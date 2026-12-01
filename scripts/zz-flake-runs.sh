# Runs test:admin and test:theme five times each, one at a time, and prints each result with its first failure line.
label="$1"
for suite in test:admin test:theme; do
  for run in 1 2 3 4 5; do
    nice -n 10 bun run ci:validate -- --step browser --suite "$suite" >"/tmp/sw023-flake-$label-$suite-$run.log" 2>&1
    status=$?
    first=$(grep -m1 -E "Locator:|Expected:" "/tmp/sw023-flake-$label-$suite-$run.log")
    echo "$label $suite run $run exit $status $first"
  done
done
