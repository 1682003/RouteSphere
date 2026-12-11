# Route Optimization

Algorithm: greedy_nearest_feasible
Version: 1.0.0

The optimizer repeatedly selects the nearest feasible unserved stop.

It uses Haversine distance, configured average vehicle speed, vehicle capacity checks, delivery-window checks, waiting time and optional return to depot.

The repeated scan has quadratic route-selection complexity.

Limitations:
- Heuristic, not globally optimal.
- Straight-line distance, not road distance.
- Fixed average speed.
- No live traffic, tolls, road closures or driver-break modeling.
