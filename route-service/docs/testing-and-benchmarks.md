# Testing and Benchmarks

Run tests:
.\.venv\Scripts\python.exe -m pytest -q

Compile:
.\.venv\Scripts\python.exe -m compileall -q app tests scripts

Dependency check:
.\.venv\Scripts\python.exe -m pip check

Route benchmark:
.\.venv\Scripts\python.exe scripts/benchmark.py

Pipeline benchmark:
.\.venv\Scripts\python.exe scripts/benchmark_pipeline.py

Benchmarks use synthetic data. Results depend on the machine and filesystem and are not production performance guarantees.
