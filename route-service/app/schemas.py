from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Vehicle(StrictModel):
    vehicle_id: str = Field(min_length=1, max_length=80)
    start_lat: float = Field(ge=-90, le=90)
    start_lon: float = Field(ge=-180, le=180)
    capacity: float = Field(gt=0, le=100000)
    speed_kmh: float = Field(gt=0, le=150, default=35)
    start_time_min: int = Field(ge=0, le=1440, default=480)
    return_to_depot: bool = True


class DeliveryStop(StrictModel):
    stop_id: str = Field(min_length=1, max_length=80)
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)
    demand: float = Field(gt=0, le=100000)
    window_start_min: int = Field(ge=0, le=2880)
    window_end_min: int = Field(ge=0, le=2880)
    service_minutes: int = Field(ge=0, le=1440, default=5)

    @model_validator(mode="after")
    def validate_window(self):
        if self.window_start_min > self.window_end_min:
            raise ValueError("window_start_min must be <= window_end_min")
        return self


class RouteRequest(StrictModel):
    vehicle: Vehicle
    stops: Annotated[list[DeliveryStop], Field(min_length=1, max_length=100)]

    @model_validator(mode="after")
    def validate_unique_stops(self):
        ids = [stop.stop_id for stop in self.stops]
        if len(ids) != len(set(ids)):
            raise ValueError("stop_id values must be unique")
        return self


class RouteLeg(StrictModel):
    sequence: int
    stop_id: str
    distance_km: float
    travel_minutes: float
    arrival_minute: float
    waiting_minutes: float
    service_start_minute: float
    departure_minute: float


class RouteResponse(StrictModel):
    algorithm: str
    algorithm_version: str
    vehicle_id: str
    stop_count: int
    total_demand: float
    capacity: float
    total_distance_km: float
    total_travel_minutes: float
    total_waiting_minutes: float
    total_service_minutes: float
    total_elapsed_minutes: float
    return_distance_km: float
    route: list[RouteLeg]
    limitations: list[str]


class IngestionRecord(StrictModel):
    record_id: str = Field(min_length=1, max_length=120)
    text: str = Field(max_length=100000)
    source: str = Field(default="unknown", max_length=200)
    metadata: dict = Field(default_factory=dict)
    dataset_version: str = Field(default="1.0.0", max_length=40)


class IngestionBatchRequest(StrictModel):
    batch_id: str = Field(min_length=1, max_length=80)
    records: Annotated[list[dict], Field(min_length=1, max_length=500)]


class IngestionBatchResponse(StrictModel):
    batch_id: str
    dataset_version: str
    received: int
    processed: int
    duplicate_count: int
    failed_count: int
    chunk_count: int
    resumed: bool
    failures: list[dict]
