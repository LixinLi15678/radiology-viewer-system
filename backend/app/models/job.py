from enum import Enum
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field
from datetime import datetime


class TaskStatus(str, Enum):
    PENDING = "PENDING"
    RUNNING = "RUNNING"
    SUCCEEDED = "SUCCEEDED"
    FAILED = "FAILED"


class JobStatus(str, Enum):
    PENDING = "PENDING"
    RUNNING = "RUNNING"
    SUCCEEDED = "SUCCEEDED"
    FAILED = "FAILED"
    PARTIAL = "PARTIAL"


class ProcessingType(str, Enum):
    GAUSSIAN_BLUR = "gaussian_blur"
    RESIZE = "resize"
    FAKE_MASK = "fake_mask"
    TOTALSEGMENTATOR = "totalsegmentator"


class TaskCreate(BaseModel):
    image_path: str
    processing_type: ProcessingType
    parameters: Dict[str, Any] = Field(default_factory=dict)


class Task(BaseModel):
    task_id: str
    job_id: str
    user_id: str
    image_path: str
    processing_type: ProcessingType
    parameters: Dict[str, Any]
    status: TaskStatus
    result_path: Optional[str] = None
    error_message: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None


class JobCreate(BaseModel):
    tasks: List[TaskCreate]


class Job(BaseModel):
    job_id: str
    user_id: str
    status: JobStatus
    total_tasks: int
    completed_tasks: int
    failed_tasks: int
    tasks: List[Task]
    created_at: datetime
    updated_at: datetime


class JobResponse(BaseModel):
    job_id: str
    status: JobStatus
    total_tasks: int
    completed_tasks: int
    failed_tasks: int
    created_at: datetime
    updated_at: datetime


class TaskResponse(BaseModel):
    task_id: str
    job_id: str
    status: TaskStatus
    processing_type: ProcessingType
    result_path: Optional[str]
    error_message: Optional[str]
    created_at: datetime
    updated_at: datetime
    started_at: Optional[datetime]
    completed_at: Optional[datetime]
