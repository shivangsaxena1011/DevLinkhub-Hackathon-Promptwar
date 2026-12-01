"""SQLAlchemy 2.0 + GeoAlchemy2 ORM models for PostgreSQL / PostGIS deployment.

Used when deploying CIVIC PULSE against PostgreSQL 16 + PostGIS 3.4 via DATABASE_URL.
In lightweight local mode without SQLAlchemy installed, app/db/database.py provides
full zero-setup SQLite WAL persistence with an identical relational schema.
"""

try:
    from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
    from sqlalchemy.dialects.postgresql import JSONB
    from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

    class Base(DeclarativeBase):
        pass

    class DepartmentORM(Base):
        __tablename__ = "departments"
        code: Mapped[str] = mapped_column(String(32), primary_key=True)
        name: Mapped[str] = mapped_column(String(128), nullable=False)
        service_domain: Mapped[str] = mapped_column(String(64), nullable=False)
        sla_target_days: Mapped[int] = mapped_column(Integer, default=7)
        official_rule_reference: Mapped[str] = mapped_column(Text, nullable=False)

    class LocationORM(Base):
        __tablename__ = "locations"
        id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
        district_code: Mapped[str] = mapped_column(String(32), nullable=False)
        district_name: Mapped[str] = mapped_column(String(64), nullable=False)
        block_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
        block_name: Mapped[str] = mapped_column(String(64), nullable=False)
        ward_cluster: Mapped[str] = mapped_column(String(64), nullable=False)
        population_est: Mapped[int] = mapped_column(Integer, nullable=False)
        centroid_lat: Mapped[float] = mapped_column(Float, nullable=False)
        centroid_lon: Mapped[float] = mapped_column(Float, nullable=False)
        is_control_area: Mapped[bool] = mapped_column(Boolean, default=False)

    class GrievanceORM(Base):
        __tablename__ = "grievances"
        id: Mapped[str] = mapped_column(String(64), primary_key=True)
        external_ref: Mapped[str | None] = mapped_column(String(64))
        submitted_at: Mapped[str] = mapped_column(DateTime(timezone=True), nullable=False)
        district_code: Mapped[str] = mapped_column(String(32), nullable=False)
        block_code: Mapped[str] = mapped_column(String(32), ForeignKey("locations.block_code"))
        department_code: Mapped[str] = mapped_column(String(32), ForeignKey("departments.code"))
        service_type: Mapped[str] = mapped_column(String(64), nullable=False)
        language: Mapped[str] = mapped_column(String(16), nullable=False)
        raw_text_redacted: Mapped[str] = mapped_column(Text, nullable=False)
        pii_redacted_count: Mapped[int] = mapped_column(Integer, default=0)
        status: Mapped[str] = mapped_column(String(32), nullable=False)
        is_repeat: Mapped[bool] = mapped_column(Boolean, default=False)
        is_reopened: Mapped[bool] = mapped_column(Boolean, default=False)
        sla_violated: Mapped[bool] = mapped_column(Boolean, default=False)
        cluster_id: Mapped[str | None] = mapped_column(String(64))
        duplicate_of_id: Mapped[str | None] = mapped_column(String(64))
        data_provenance: Mapped[str] = mapped_column(String(32), default="SYNTHETIC_DEMO")

    class OperationalSignalORM(Base):
        __tablename__ = "operational_signals"
        id: Mapped[str] = mapped_column(String(64), primary_key=True)
        recorded_at: Mapped[str] = mapped_column(DateTime(timezone=True), nullable=False)
        district_code: Mapped[str] = mapped_column(String(32), nullable=False)
        block_code: Mapped[str] = mapped_column(String(32), ForeignKey("locations.block_code"))
        department_code: Mapped[str] = mapped_column(String(32), ForeignKey("departments.code"))
        asset_id: Mapped[str | None] = mapped_column(String(64))
        signal_type: Mapped[str] = mapped_column(String(48), nullable=False)
        severity: Mapped[float] = mapped_column(Float, nullable=False)
        duration_hours: Mapped[float] = mapped_column(Float, default=0.0)
        metric_value: Mapped[float | None] = mapped_column(Float)
        metric_unit: Mapped[str | None] = mapped_column(String(32))
        summary: Mapped[str] = mapped_column(Text, nullable=False)
        data_provenance: Mapped[str] = mapped_column(String(32), default="SYNTHETIC_DEMO")

    class InterventionLedgerORM(Base):
        __tablename__ = "intervention_ledger"
        id: Mapped[str] = mapped_column(String(64), primary_key=True)
        scenario_id: Mapped[str | None] = mapped_column(String(64))
        title: Mapped[str] = mapped_column(String(256), nullable=False)
        department_code: Mapped[str] = mapped_column(String(32), nullable=False)
        district_code: Mapped[str] = mapped_column(String(32), nullable=False)
        block_code: Mapped[str] = mapped_column(String(32), nullable=False)
        control_block_code: Mapped[str | None] = mapped_column(String(32))
        service_type: Mapped[str] = mapped_column(String(64), nullable=False)
        responsible_role: Mapped[str] = mapped_column(String(64), nullable=False)
        resources_allocated: Mapped[str] = mapped_column(Text, nullable=False)
        estimated_cost_inr: Mapped[float] = mapped_column(Float, default=0.0)
        planned_start: Mapped[str] = mapped_column(String(32), nullable=False)
        planned_end: Mapped[str] = mapped_column(String(32), nullable=False)
        status: Mapped[str] = mapped_column(String(32), default="proposed")
        approved_by: Mapped[str | None] = mapped_column(String(64))
        approved_at: Mapped[str | None] = mapped_column(DateTime(timezone=True))
        pre_metrics: Mapped[dict] = mapped_column(JSONB, default=dict)
        post_metrics: Mapped[dict] = mapped_column(JSONB, default=dict)
        outcome_verdict: Mapped[str | None] = mapped_column(String(64))
        officer_feedback: Mapped[str | None] = mapped_column(Text)

except ImportError:
    Base = None  # Lightweight SQLite mode active
