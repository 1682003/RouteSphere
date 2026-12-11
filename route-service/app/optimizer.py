import math

from .schemas import RouteLeg, RouteRequest, RouteResponse


class RouteInfeasibleError(Exception):
    def __init__(self, message: str, unserved_stop_ids: list[str]):
        super().__init__(message)
        self.unserved_stop_ids = unserved_stop_ids


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    radius = 6371.0088

    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)

    value = (
        math.sin(dlat / 2) ** 2
        + math.cos(p1) * math.cos(p2) * math.sin(dlon / 2) ** 2
    )

    return 2 * radius * math.asin(math.sqrt(min(1.0, value)))


def optimize_route(request: RouteRequest) -> RouteResponse:
    vehicle = request.vehicle
    stops = list(request.stops)

    total_demand = sum(stop.demand for stop in stops)

    if total_demand > vehicle.capacity:
        raise RouteInfeasibleError(
            f"Total demand {total_demand:.2f} exceeds vehicle capacity "
            f"{vehicle.capacity:.2f}",
            [stop.stop_id for stop in stops],
        )

    current_lat = vehicle.start_lat
    current_lon = vehicle.start_lon
    current_time = float(vehicle.start_time_min)

    total_distance = 0.0
    total_travel = 0.0
    total_waiting = 0.0
    total_service = 0.0

    remaining = {stop.stop_id: stop for stop in stops}
    route: list[RouteLeg] = []

    while remaining:
        feasible = []

        for stop in remaining.values():
            distance = haversine_km(
                current_lat,
                current_lon,
                stop.lat,
                stop.lon,
            )

            travel_minutes = (distance / vehicle.speed_kmh) * 60
            arrival = current_time + travel_minutes
            service_start = max(arrival, float(stop.window_start_min))

            if service_start <= stop.window_end_min:
                waiting = service_start - arrival
                feasible.append(
                    (
                        distance,
                        service_start,
                        stop.stop_id,
                        stop,
                        travel_minutes,
                        arrival,
                        waiting,
                    )
                )

        if not feasible:
            raise RouteInfeasibleError(
                "No remaining delivery stop can be reached within its time window",
                list(remaining.keys()),
            )

        feasible.sort(key=lambda item: (item[0], item[1], item[2]))

        (
            distance,
            service_start,
            stop_id,
            stop,
            travel_minutes,
            arrival,
            waiting,
        ) = feasible[0]

        departure = service_start + stop.service_minutes

        route.append(
            RouteLeg(
                sequence=len(route) + 1,
                stop_id=stop_id,
                distance_km=round(distance, 3),
                travel_minutes=round(travel_minutes, 2),
                arrival_minute=round(arrival, 2),
                waiting_minutes=round(waiting, 2),
                service_start_minute=round(service_start, 2),
                departure_minute=round(departure, 2),
            )
        )

        total_distance += distance
        total_travel += travel_minutes
        total_waiting += waiting
        total_service += stop.service_minutes

        current_lat = stop.lat
        current_lon = stop.lon
        current_time = departure

        del remaining[stop_id]

    return_distance = 0.0

    if vehicle.return_to_depot:
        return_distance = haversine_km(
            current_lat,
            current_lon,
            vehicle.start_lat,
            vehicle.start_lon,
        )

        return_travel = (return_distance / vehicle.speed_kmh) * 60
        total_distance += return_distance
        total_travel += return_travel
        current_time += return_travel

    elapsed = current_time - vehicle.start_time_min

    return RouteResponse(
        algorithm="greedy_nearest_feasible",
        algorithm_version="1.0.0",
        vehicle_id=vehicle.vehicle_id,
        stop_count=len(route),
        total_demand=round(total_demand, 2),
        capacity=vehicle.capacity,
        total_distance_km=round(total_distance, 3),
        total_travel_minutes=round(total_travel, 2),
        total_waiting_minutes=round(total_waiting, 2),
        total_service_minutes=round(total_service, 2),
        total_elapsed_minutes=round(elapsed, 2),
        return_distance_km=round(return_distance, 3),
        route=route,
        limitations=[
            "Greedy heuristic; it does not guarantee a globally optimal route.",
            "Uses straight-line haversine distance, not road-network distance.",
            "Travel time uses a fixed average vehicle speed.",
            "Does not model live traffic, road closures, tolls, or driver breaks.",
            "Delivery windows are checked against service start time.",
        ],
    )
