from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import os

from app.api import jobs, tasks, upload, workflows
from app.monitoring.metrics import metrics

app = FastAPI(
    title="Radiology Image Viewer API",
    description="Backend API for multi-modal medical image processing with user isolation and DAG workflows",
    version="1.0.0"
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:3001"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(jobs.router)
app.include_router(tasks.router)
app.include_router(upload.router)
app.include_router(workflows.router)

# Serve processed images
if os.path.exists("processed_images"):
    app.mount("/processed", StaticFiles(directory="processed_images"), name="processed")

# Serve uploaded files
if os.path.exists("uploads"):
    app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")


@app.get("/")
async def root():
    return {
        "message": "Radiology Image Viewer API",
        "version": "1.0.0",
        "docs": "/docs"
    }


@app.get("/health")
async def health_check():
    return {"status": "healthy"}


@app.get("/metrics")
async def get_metrics():
    """
    Prometheus metrics endpoint.
    Returns metrics in Prometheus text format.
    """
    return Response(
        content=metrics.get_metrics_text(),
        media_type="text/plain; version=0.0.4; charset=utf-8"
    )


@app.get("/metrics/stats")
async def get_metrics_stats():
    """
    JSON metrics endpoint for dashboard.
    Returns current statistics in JSON format.
    """
    return metrics.get_current_stats()


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
