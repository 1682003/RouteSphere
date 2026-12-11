from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    service_name: str = "RouteSphere Route Optimization Service"
    environment: str = "development"
    service_api_key: str = "routesphere-local-development-key"
    max_stops: int = 100
    default_speed_kmh: float = 35.0

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
