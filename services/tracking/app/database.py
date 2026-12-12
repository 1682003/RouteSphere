from contextlib import contextmanager
from uuid import UUID

import psycopg
from psycopg.rows import dict_row

from .config import settings


def get_connection():
    if not settings.database_url:
        raise RuntimeError("Database configuration is missing")

    return psycopg.connect(
        settings.database_url,
        row_factory=dict_row,
        connect_timeout=5,
    )


@contextmanager
def database_connection(tenant_id: UUID):
    """
    Open a tenant-scoped transaction.

    SET LOCAL semantics are provided by set_config(..., true):
    the tenant context automatically resets when the transaction ends.
    """
    if not tenant_id:
        raise ValueError("Tenant context is required")

    connection = get_connection()

    try:
        connection.execute(
            "SELECT set_config('app.tenant_id', %s, true)",
            (str(tenant_id),),
        )

        yield connection
        connection.commit()

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


def check_database():
    with get_connection() as connection:
        connection.execute("SELECT 1").fetchone()
