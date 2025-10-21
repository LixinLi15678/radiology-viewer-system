from fastapi import APIRouter, Header, HTTPException, BackgroundTasks
from typing import Optional, List
import uuid
import asyncio
from datetime import datetime

from app.models.job import (
    Job, JobCreate, JobResponse, Task, TaskResponse,
    JobStatus, TaskStatus
)
from app.services.storage import storage
from app.workers.image_processor import processor
from app.monitoring.metrics import metrics


router = APIRouter(prefix="/jobs", tags=["jobs"])


@router.post("", response_model=JobResponse, status_code=201)
async def create_job(
    job_create: JobCreate,
    background_tasks: BackgroundTasks,
    x_user_id: str = Header(..., alias="X-User-ID")
):
    """
    Submit one or more image processing tasks.
    Requires X-User-ID header for user isolation.
    """
    if not x_user_id:
        raise HTTPException(status_code=400, detail="X-User-ID header is required")

    # Create job
    job_id = str(uuid.uuid4())
    now = datetime.utcnow()

    # Create tasks
    tasks = []
    task_ids = []
    for task_create in job_create.tasks:
        task_id = str(uuid.uuid4())
        task = Task(
            task_id=task_id,
            job_id=job_id,
            user_id=x_user_id,
            image_path=task_create.image_path,
            processing_type=task_create.processing_type,
            parameters=task_create.parameters,
            status=TaskStatus.PENDING,
            created_at=now,
            updated_at=now
        )
        tasks.append(task)
        task_ids.append(task_id)

    # Create job
    job = Job(
        job_id=job_id,
        user_id=x_user_id,
        status=JobStatus.PENDING,
        total_tasks=len(tasks),
        completed_tasks=0,
        failed_tasks=0,
        tasks=tasks,
        created_at=now,
        updated_at=now
    )

    # Store job
    await storage.create_job(x_user_id, job)

    # Record queued tasks in metrics
    for _ in task_ids:
        metrics.task_queued(x_user_id)

    # Schedule task processing directly in event loop
    for task_id in task_ids:
        asyncio.create_task(processor.process_task(x_user_id, task_id))

    return JobResponse(
        job_id=job.job_id,
        status=job.status,
        total_tasks=job.total_tasks,
        completed_tasks=job.completed_tasks,
        failed_tasks=job.failed_tasks,
        created_at=job.created_at,
        updated_at=job.updated_at
    )


@router.get("/{job_id}", response_model=Job)
async def get_job(
    job_id: str,
    x_user_id: str = Header(..., alias="X-User-ID")
):
    """
    Query job status and details.
    Only returns jobs belonging to the requesting user.
    """
    if not x_user_id:
        raise HTTPException(status_code=400, detail="X-User-ID header is required")

    job = await storage.get_job(x_user_id, job_id)
    if not job:
        raise HTTPException(
            status_code=404,
            detail=f"Job {job_id} not found for user {x_user_id}"
        )

    return job


@router.get("", response_model=List[JobResponse])
async def list_jobs(
    x_user_id: str = Header(..., alias="X-User-ID")
):
    """
    List all jobs for the requesting user.
    """
    if not x_user_id:
        raise HTTPException(status_code=400, detail="X-User-ID header is required")

    jobs = await storage.list_user_jobs(x_user_id)

    return [
        JobResponse(
            job_id=job.job_id,
            status=job.status,
            total_tasks=job.total_tasks,
            completed_tasks=job.completed_tasks,
            failed_tasks=job.failed_tasks,
            created_at=job.created_at,
            updated_at=job.updated_at
        )
        for job in jobs
    ]
