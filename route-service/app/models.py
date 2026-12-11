from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Coordinate(StrictModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class DeliveryStop(StrictModel):
    stop_id: str = Field(min_length=1, max_length=80)
    location: Coordinate
    demand: float = Field(gt=0, le=100000)
    window_start: int = Field(ge=0, le=1440)
    window_end: int = Field(ge=0, le=1440)
    service_minutes: int = Field(default=5, ge=0, le=240)

    @field_validator("stop_id")
    @classmethod
    def clean_stop_id(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("stop_id cannot be empty")
        return value

    @model_validator(mode="after")
    def valid_window(self):
        if self.window_end < self.window_start:
            raise ValueError("window_end must be >= window_start")
        return self


class RouteRequest(StrictModel):
    depot: Coordinate
    vehicle_capacity: float = Field(gt=0, le=1000000)
    average_speed_kmh: float = Field(default=35, gt=0, le=150)
    departure_minute: int = Field(default=480, ge=0, le=1440)
    return_to_depot: bool = True
    stops: list[DeliveryStop] = Field(min_length=1, max_length=100)

    @model_validator(mode="after")
    def unique_stop_ids(self):
        ids = [stop.stop_id for stop in self.stops]
        if len(ids) != len(set(ids)):
            raise ValueError("stop_id values must be unique")
        if sum(stop.demand for stop in self.stops) > self.vehicle_capacity:
            raise ValueError("Total shipment demand exceeds vehicle capacity")
        return self


class PlannedStop(StrictModel):
    sequence: int
    stop_id: str
    arrival_minute: int
    departure_minute: int
    distance_from_previous_km: float
    travel_minutes: int
    waiting_minutes: int


class RouteResponse(StrictModel):
    algorithm: str
    algorithm_version: str
    feasible: bool
    total_distance_km: float
    total_travel_minutes: int
    total_waiting_minutes: int
    total_service_minutes: int
    finish_minute: int
    vehicle_capacity: float
    allocated_demand: float
    capacity_remaining: float
    route: list[PlannedStop]
    return_distance_km: float
    limitations: list[str]


class PipelineRecord(StrictModel):
    record_id: str = Field(min_length=1, max_length=100)
    tenant_id: str = Field(min_length=1, max_length=100)
    source_type: str = Field(min_length=1, max_length=50)
    content: str = Field(max_length=20000)
    source_version: str = Field(default="1", max_length=50)


class PipelineRequest(StrictModel):
    records: list[PipelineRecord] = Field(min_length=1, max_length=500)
    chunk_size: int = Field(default=500, ge=100, le=2000)
    overlap: int = Field(default=50, ge=0, le=500)

    @model_validator(mode="after")
    def validate_overlap(self):
        if self.overlap >= self.chunk_size:
            raise ValueError("overlap must be smaller than chunk_size")
        return self
