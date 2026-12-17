
import pandas as pd
import io

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from app.database import Base, SessionLocal, engine
from app.models import UploadHistory, SalesRecord


app = FastAPI(
    title="Business Analytics and Reporting Platform",
    description="API for uploading, processing, and analysing business data",
    version="1.0.0"
)

Base.metadata.create_all(bind=engine)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# CSV VALIDATION
def validate_sales_csv(contents):
    try:
        df = pd.read_csv(io.BytesIO(contents))
    except Exception as e:
        raise HTTPException(
            status_code=400,
            detail=f"Unable to read CSV file: {str(e)}"
        )

    required_columns = [
        "date",
        "product",
        "category",
        "quantity",
        "price",
        "cost"
    ]

    missing_columns = [
        column for column in required_columns
        if column not in df.columns
    ]

    if missing_columns:
        raise HTTPException(
            status_code=400,
            detail=f"Missing CSV columns: {', '.join(missing_columns)}"
        )

    if df.empty:
        raise HTTPException(
            status_code=400,
            detail="CSV file contains no sales records"
        )

    try:
        df["date"] = pd.to_datetime(
            df["date"], errors="raise"
        ).dt.date

        df["quantity"] = pd.to_numeric(
            df["quantity"], errors="raise"
        )

        df["price"] = pd.to_numeric(
            df["price"], errors="raise"
        )

        df["cost"] = pd.to_numeric(
            df["cost"], errors="raise"
        )

    except Exception:
        raise HTTPException(
            status_code=400,
            detail="Date, quantity, price or cost contains invalid values"
        )

    if df.isnull().any().any():
        raise HTTPException(
            status_code=400,
            detail="CSV contains missing values"
        )

    if (df["product"].astype(str).str.strip() == "").any():
        raise HTTPException(
            status_code=400,
            detail="Product name cannot be empty"
        )

    if (df["category"].astype(str).str.strip() == "").any():
        raise HTTPException(
            status_code=400,
            detail="Category cannot be empty"
        )

    if (df["quantity"] <= 0).any():
        raise HTTPException(
            status_code=400,
            detail="Quantity must be greater than zero"
        )

    if (df["quantity"] % 1 != 0).any():
        raise HTTPException(
            status_code=400,
            detail="Quantity must be a whole number"
        )

    if (df["price"] < 0).any():
        raise HTTPException(
            status_code=400,
            detail="Price cannot be negative"
        )

    if (df["cost"] < 0).any():
        raise HTTPException(
            status_code=400,
            detail="Cost cannot be negative"
        )

    df["quantity"] = df["quantity"].astype(int)

    return df


# HOME
@app.get("/")
def home():
    return {
        "message": "Welcome to Business Analytics and Reporting Platform"
    }


# HEALTH CHECK
@app.get("/health")
def health_check():
    return {
        "status": "healthy"
    }


# DATABASE TEST
@app.get("/database-test")
def database_test():
    try:
        with engine.connect():
            return {
                "status": "success",
                "message": "PostgreSQL database connected successfully"
            }
    except Exception as e:
        return {
            "status": "error",
            "message": str(e)
        }


# GET UPLOAD HISTORY
@app.get("/upload-history")
def get_upload_history():
    db = SessionLocal()

    try:
        history_records = (
            db.query(UploadHistory)
            .order_by(UploadHistory.uploaded_at.desc())
            .all()
        )

        return [
            {
                "id": record.id,
                "filename": record.filename,
                "total_rows": record.total_rows,
                "valid_rows": record.valid_rows,
                "invalid_rows": record.invalid_rows,
                "uploaded_at": (
                    record.uploaded_at.isoformat()
                    if record.uploaded_at
                    else None
                )
            }
            for record in history_records
        ]

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error retrieving upload history: {str(e)}"
        )

    finally:
        db.close()


# DELETE UPLOAD HISTORY
@app.delete("/upload-history/{upload_id}")
def delete_upload_history(upload_id: int):
    db = SessionLocal()

    try:
        history = (
            db.query(UploadHistory)
            .filter(UploadHistory.id == upload_id)
            .first()
        )

        if not history:
            raise HTTPException(
                status_code=404,
                detail="Upload history not found"
            )

        # Delete related sales records first
        db.query(SalesRecord).filter(
            SalesRecord.upload_id == upload_id
        ).delete(synchronize_session=False)

        # Delete upload history
        db.delete(history)

        db.commit()

        return {
            "message": "Upload history deleted successfully",
            "upload_id": upload_id
        }

    except HTTPException:
        raise

    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"Error deleting upload history: {str(e)}"
        )

    finally:
        db.close()


# UPLOAD CSV AND SAVE TO DATABASE
@app.post("/upload-csv")
async def upload_csv(file: UploadFile = File(...)):
    if not file.filename.lower().endswith(".csv"):
        raise HTTPException(
            status_code=400,
            detail="Please upload a CSV file"
        )

    db = SessionLocal()

    try:
        contents = await file.read()
        df = validate_sales_csv(contents)

        history = UploadHistory(
            filename=file.filename,
            total_rows=len(df),
            valid_rows=len(df),
            invalid_rows=0
        )

        db.add(history)
        db.flush()

        records = []

        for _, row in df.iterrows():
            record = SalesRecord(
                upload_id=history.id,
                date=row["date"],
                product=str(row["product"]),
                category=str(row["category"]),
                quantity=int(row["quantity"]),
                price=float(row["price"]),
                cost=float(row["cost"])
            )

            records.append(record)

        db.add_all(records)
        db.commit()

        return {
            "message": "CSV uploaded and saved successfully",
            "filename": file.filename,
            "upload_id": history.id,
            "total_rows": len(df),
            "saved_records": len(records)
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail=f"Error processing CSV: {str(e)}"
        )

    finally:
        db.close()


# SALES ANALYTICS
@app.post("/sales-analytics")
async def sales_analytics(file: UploadFile = File(...)):
    if not file.filename.lower().endswith(".csv"):
        raise HTTPException(
            status_code=400,
            detail="Please upload a CSV file"
        )

    try:
        contents = await file.read()
        df = validate_sales_csv(contents)

        # Calculate revenue, cost and profit
        df["revenue"] = df["quantity"] * df["price"]
        df["total_cost"] = df["quantity"] * df["cost"]
        df["profit"] = df["revenue"] - df["total_cost"]

        # Prepare records for React
        sales_records = df.copy()
        sales_records["date"] = sales_records["date"].astype(str)

        sales_records = sales_records.fillna("").to_dict(
            orient="records"
        )

        # Calculate summary analytics
        total_revenue = df["revenue"].sum()
        total_cost = df["total_cost"].sum()
        total_profit = df["profit"].sum()
        total_quantity = df["quantity"].sum()
        total_transactions = len(df)

        # Category analytics
        category_revenue = (
            df.groupby("category")["revenue"]
            .sum()
            .to_dict()
        )

        category_profit = (
            df.groupby("category")["profit"]
            .sum()
            .to_dict()
        )

        # Product analytics
        product_revenue = (
            df.groupby("product")["revenue"]
            .sum()
            .to_dict()
        )

        product_profit = (
            df.groupby("product")["profit"]
            .sum()
            .to_dict()
        )

        return {
            "sales_records": sales_records,
            "total_revenue": float(total_revenue),
            "total_cost": float(total_cost),
            "total_profit": float(total_profit),
            "total_products_sold": int(total_quantity),
            "total_transactions": int(total_transactions),
            "category_revenue": category_revenue,
            "category_profit": category_profit,
            "product_revenue": product_revenue,
            "product_profit": product_profit
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=400,
            detail=f"Error processing sales data: {str(e)}"
        )
