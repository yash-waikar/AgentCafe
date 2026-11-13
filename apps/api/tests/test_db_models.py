from app.models import Agent, Base
from sqlalchemy import create_engine
from sqlalchemy.orm import Session


def test_schema_roundtrip_sqlite() -> None:
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    with Session(engine) as s:
        s.add(Agent(name="a", allowed_tools=["search"]))
        s.commit()
        assert s.query(Agent).one().allowed_tools == ["search"]
