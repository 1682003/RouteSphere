from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    service_name: str = "RouteSphere Tracking Service"
    environment: str = "development"
    database_url: str = ""
    test_database_url: str = Field(
        default="",
        validation_alias="TRACKING_TEST_DATABASE_URL",
    )
    service_api_key: str = ""
    max_page_size: int = 100

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
