import json
import asyncio
from typing import Dict, List, Optional
from datetime import datetime
from app.models.job import Job, Task, JobStatus, TaskStatus
from app.models.workflow import Workflow


class InMemoryStorage:
    """
    In-memory storage for jobs, tasks, and workflows with user isolation.
    In production, this should be replaced with Redis or a database.
    """

    def __init__(self):
        self._jobs: Dict[str, Dict[str, Job]] = {}  # {user_id: {job_id: Job}}
        self._tasks: Dict[str, Dict[str, Task]] = {}  # {user_id: {task_id: Task}}
        self._workflows: Dict[str, Dict[str, Workflow]] = {}  # {user_id: {workflow_id: Workflow}}
        self._lock = asyncio.Lock()

    async def create_job(self, user_id: str, job: Job) -> Job:
        async with self._lock:
            if user_id not in self._jobs:
                self._jobs[user_id] = {}
            self._jobs[user_id][job.job_id] = job

            # Store tasks
            if user_id not in self._tasks:
                self._tasks[user_id] = {}
            for task in job.tasks:
                self._tasks[user_id][task.task_id] = task

            return job

    async def get_job(self, user_id: str, job_id: str) -> Optional[Job]:
        async with self._lock:
            if user_id not in self._jobs:
                return None
            return self._jobs[user_id].get(job_id)

    async def get_task(self, user_id: str, task_id: str) -> Optional[Task]:
        async with self._lock:
            if user_id not in self._tasks:
                return None
            return self._tasks[user_id].get(task_id)

    async def update_task_status(
        self,
        user_id: str,
        task_id: str,
        status: TaskStatus,
        result_path: Optional[str] = None,
        error_message: Optional[str] = None
    ) -> Optional[Task]:
        async with self._lock:
            if user_id not in self._tasks:
                return None

            task = self._tasks[user_id].get(task_id)
            if not task:
                return None

            task.status = status
            task.updated_at = datetime.utcnow()

            if status == TaskStatus.RUNNING and not task.started_at:
                task.started_at = datetime.utcnow()

            if status in [TaskStatus.SUCCEEDED, TaskStatus.FAILED]:
                task.completed_at = datetime.utcnow()

            if result_path:
                task.result_path = result_path
            if error_message:
                task.error_message = error_message

            # Update job status
            job = self._jobs[user_id].get(task.job_id)
            if job:
                await self._update_job_status(user_id, job)

            return task

    async def _update_job_status(self, user_id: str, job: Job):
        """Update job status based on task statuses"""
        completed = sum(1 for t in job.tasks if t.status == TaskStatus.SUCCEEDED)
        failed = sum(1 for t in job.tasks if t.status == TaskStatus.FAILED)
        running = sum(1 for t in job.tasks if t.status == TaskStatus.RUNNING)

        job.completed_tasks = completed
        job.failed_tasks = failed
        job.updated_at = datetime.utcnow()

        if failed == len(job.tasks):
            job.status = JobStatus.FAILED
        elif completed == len(job.tasks):
            job.status = JobStatus.SUCCEEDED
        elif completed + failed == len(job.tasks) and failed > 0:
            job.status = JobStatus.PARTIAL
        elif running > 0 or completed > 0:
            job.status = JobStatus.RUNNING
        else:
            job.status = JobStatus.PENDING

    async def list_user_jobs(self, user_id: str) -> List[Job]:
        async with self._lock:
            if user_id not in self._jobs:
                return []
            return list(self._jobs[user_id].values())

    # Workflow storage methods
    async def create_workflow(self, user_id: str, workflow: Workflow) -> Workflow:
        """Create a new workflow"""
        async with self._lock:
            if user_id not in self._workflows:
                self._workflows[user_id] = {}
            self._workflows[user_id][workflow.workflow_id] = workflow
            return workflow

    async def get_workflow(self, user_id: str, workflow_id: str) -> Optional[Workflow]:
        """Get a workflow by ID"""
        async with self._lock:
            if user_id not in self._workflows:
                return None
            return self._workflows[user_id].get(workflow_id)

    async def update_workflow(self, user_id: str, workflow: Workflow) -> Optional[Workflow]:
        """Update an existing workflow"""
        async with self._lock:
            if user_id not in self._workflows:
                return None
            if workflow.workflow_id not in self._workflows[user_id]:
                return None
            self._workflows[user_id][workflow.workflow_id] = workflow
            return workflow

    async def list_user_workflows(self, user_id: str) -> List[Workflow]:
        """List all workflows for a user"""
        async with self._lock:
            if user_id not in self._workflows:
                return []
            return list(self._workflows[user_id].values())

    async def delete_workflow(self, user_id: str, workflow_id: str) -> bool:
        """Delete a workflow"""
        async with self._lock:
            if user_id not in self._workflows:
                return False
            if workflow_id not in self._workflows[user_id]:
                return False
            del self._workflows[user_id][workflow_id]
            return True


# Global storage instance
storage = InMemoryStorage()
