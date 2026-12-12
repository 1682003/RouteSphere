import json
import statistics
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import URLError
from urllib.request import urlopen

BASE_URL = "http://127.0.0.1:8010"
REQUESTS_PER_ENDPOINT = 100

ENDPOINTS = {
    "health": f"{BASE_URL}/health",
    "readiness": f"{BASE_URL}/ready",
}


def percentile(values, percent):
    ordered = sorted(values)
    index = max(0, min(len(ordered) - 1, round((percent / 100) * (len(ordered) - 1))))
    return ordered[index]


def benchmark_endpoint(name, url):
    timings = []

    for _ in range(REQUESTS_PER_ENDPOINT):
        start = time.perf_counter()

        try:
            with urlopen(url, timeout=5) as response:
                response.read()
                if response.status != 200:
                    raise RuntimeError(f"{name} returned HTTP {response.status}")
        except (URLError, TimeoutError) as exc:
            raise RuntimeError(f"{name} benchmark failed: {exc}") from exc

        timings.append((time.perf_counter() - start) * 1000)

    return {
        "requests": len(timings),
        "successes": len(timings),
        "failures": 0,
        "mean_ms": round(statistics.mean(timings), 3),
        "median_ms": round(statistics.median(timings), 3),
        "p95_ms": round(percentile(timings, 95), 3),
        "p99_ms": round(percentile(timings, 99), 3),
        "min_ms": round(min(timings), 3),
        "max_ms": round(max(timings), 3),
    }


def main():
    results = {
        "assessment": "RouteSphere Assessment 06",
        "benchmark": "Tracking service health/readiness HTTP latency",
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "base_url": BASE_URL,
        "requests_per_endpoint": REQUESTS_PER_ENDPOINT,
        "endpoints": {},
    }

    for name, url in ENDPOINTS.items():
        print(f"Benchmarking {name}: {REQUESTS_PER_ENDPOINT} requests")
        results["endpoints"][name] = benchmark_endpoint(name, url)
        print(json.dumps(results["endpoints"][name], indent=2))

    output_dir = Path(__file__).resolve().parents[1] / "evidence"
    output_dir.mkdir(parents=True, exist_ok=True)

    json_path = output_dir / "tracking-benchmark.json"
    json_path.write_text(json.dumps(results, indent=2), encoding="utf-8")

    lines = [
        "# Tracking Service Benchmark Evidence",
        "",
        f"- Timestamp (UTC): {results['timestamp_utc']}",
        f"- Service: {BASE_URL}",
        f"- Requests per endpoint: {REQUESTS_PER_ENDPOINT}",
        "- Scope: HTTP health and readiness endpoint latency.",
        "- This is not a tracking-event ingestion throughput benchmark.",
        "",
        "| Endpoint | Requests | Failures | Mean (ms) | Median (ms) | P95 (ms) | P99 (ms) |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]

    for name, metrics in results["endpoints"].items():
        lines.append(
            f"| {name} | {metrics['requests']} | {metrics['failures']} "
            f"| {metrics['mean_ms']} | {metrics['median_ms']} "
            f"| {metrics['p95_ms']} | {metrics['p99_ms']} |"
        )

    lines += [
        "",
        "## Method",
        "",
        "The benchmark sends sequential HTTP GET requests to `/health` and `/ready`.",
        "Each request must return HTTP 200. Latency is measured client-side using",
        "Python's `time.perf_counter()`. Results are environment-dependent and are",
        "not a production capacity guarantee.",
        "",
    ]

    md_path = output_dir / "tracking-benchmark.md"
    md_path.write_text("\n".join(lines), encoding="utf-8")

    print(f"\nJSON evidence: {json_path}")
    print(f"Markdown evidence: {md_path}")


if __name__ == "__main__":
    main()
