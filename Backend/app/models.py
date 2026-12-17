
from sqlalchemy import (
    Column,
    Integer,
    String,
    DateTime,
    Date,
    Float,
    ForeignKey
)
from sqlalchemy.sql import func

from app.database import Base


class UploadHistory(Base):
    __tablename__ = "upload_history"

    id = Column(Integer, primary_key=True, index=True)
    filename = Column(String, nullable=False)

    total_rows = Column(Integer, default=0)
    valid_rows = Column(Integer, default=0)
    invalid_rows = Column(Integer, default=0)

    uploaded_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )


class SalesRecord(Base):
    __tablename__ = "sales_records"

    id = Column(Integer, primary_key=True, index=True)

    upload_id = Column(
        Integer,
        ForeignKey("upload_history.id")
    )

    date = Column(Date)
    product = Column(String, nullable=False)
    category = Column(String)
    quantity = Column(Integer)
    price = Column(Float)
    cost = Column(Float)
