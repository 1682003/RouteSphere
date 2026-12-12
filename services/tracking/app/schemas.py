from datetime import datetime, timezone
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


class TrackingEventCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    event_id: str = Field(min_length=8, max_length=120)
    shipment_id: UUID
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    recorded_at: datetime
    source: str = Field(default="GPS", min_length=2, max_length=50)
    metadata: dict[str, Any] = Field(default_factory=dict)

    @field_validator("recorded_at")
    @classmethod
    def validate_timestamp(cls, value):
        if value.tzinfo is None:
            raise ValueError("recorded_at must include timezone information")
        return value.astimezone(timezone.utc)


class TrackingEventResponse(BaseModel):
    id: UUID
    shipment_id: UUID
    latitude: float
    longitude: float
    recorded_at: datetime
    received_at: datetime
    source: str
    metadata: dict[str, Any]


class TrackingIngestionResponse(BaseModel):
    status: str
    duplicate: bool
    event: dict


class TrackingListResponse(BaseModel):
    items: list[dict]
    page: int
    page_size: int
    total: int
    has_more: bool
