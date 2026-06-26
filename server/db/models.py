from datetime import datetime
from typing import Optional

from sqlmodel import Field, SQLModel


class JobLog(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    tool: str
    status: str
    created_at: datetime = Field(default_factory=datetime.utcnow)
    message: Optional[str] = None
