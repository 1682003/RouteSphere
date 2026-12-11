import json
import time

from app.models import RouteRequest
from app.optimizer import optimize_route


with open("data/samples/route_request.json", encoding="utf-8") as file:
    payload = json.load(file)

request = RouteRequest.model_validate(payload)

started = time.perf_counter()

for _ in range(100):
    optimize_route(request)

elapsed = time.perf_counter() - started

print("Benchmark: 100 route optimizations")
print(f"Total seconds: {elapsed:.6f}")
print(f"Average milliseconds: {(elapsed / 100) * 1000:.3f}")
