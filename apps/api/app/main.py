from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_session
from app.models import Agent

app = FastAPI(title="Agent Inspection Shop API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)


class AgentOut(BaseModel):
    id: str
    name: str
    description: str
    declared_purpose: str
    allowed_tools: list[str]


@app.get("/health")
def health(session: Session = Depends(get_session)) -> dict[str, str]:
    session.execute(text("SELECT 1"))
    return {"status": "ok"}


@app.get("/agents", response_model=list[AgentOut])
def list_agents(session: Session = Depends(get_session)) -> list[Agent]:
    return list(session.scalars(select(Agent).order_by(Agent.name)))
