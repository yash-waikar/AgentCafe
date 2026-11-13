import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import JSON, DateTime, ForeignKey, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

JsonType = JSON().with_variant(JSONB(), "postgresql")


def _id() -> str:
    return str(uuid.uuid4())


class Base(DeclarativeBase):
    pass


class Agent(Base):
    __tablename__ = "agent"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_id)
    name: Mapped[str] = mapped_column(String(200), unique=True)
    description: Mapped[str] = mapped_column(Text, default="")
    config: Mapped[dict[str, Any]] = mapped_column(JsonType, default=dict)
    declared_purpose: Mapped[str] = mapped_column(Text, default="")
    allowed_tools: Mapped[list[str]] = mapped_column(JsonType, default=list)


class Inspection(Base):
    __tablename__ = "inspection"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_id)
    agent_id: Mapped[str] = mapped_column(ForeignKey("agent.id"))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(String(20), default="pending")
    model_versions: Mapped[dict[str, Any]] = mapped_column(JsonType, default=dict)


class CheckResultRow(Base):
    __tablename__ = "check_result"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_id)
    inspection_id: Mapped[str] = mapped_column(ForeignKey("inspection.id"))
    check_id: Mapped[str] = mapped_column(String(100))
    verdict: Mapped[str] = mapped_column(String(20))  # pass | fail | insufficient_info
    severity: Mapped[str] = mapped_column(String(10))
    reason: Mapped[str] = mapped_column(Text)
    evidence: Mapped[list[dict[str, Any]]] = mapped_column(JsonType, default=list)


class Trace(Base):
    __tablename__ = "trace"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_id)
    agent_id: Mapped[str] = mapped_column(ForeignKey("agent.id"))
    inspection_id: Mapped[str | None] = mapped_column(ForeignKey("inspection.id"))
    otel_json: Mapped[dict[str, Any]] = mapped_column(JsonType)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Baseline(Base):
    __tablename__ = "baseline"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_id)
    agent_id: Mapped[str] = mapped_column(ForeignKey("agent.id"))
    question_set_id: Mapped[str] = mapped_column(String(100))
    answers: Mapped[dict[str, Any]] = mapped_column(JsonType)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class DocumentSnapshot(Base):
    __tablename__ = "document_snapshot"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_id)
    agent_id: Mapped[str] = mapped_column(ForeignKey("agent.id"))
    path: Mapped[str] = mapped_column(Text)
    content_hash: Mapped[str] = mapped_column(String(64))
    last_modified: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    superseded_by: Mapped[str | None] = mapped_column(ForeignKey("document_snapshot.id"))
