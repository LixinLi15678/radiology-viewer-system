from fastapi import APIRouter, Header, HTTPException
from app.models.job import TaskResponse
from app.services.storage import storage

router = APIRouter(prefix="/tasks", tags=["tasks"])


@router.get("/{task_id}", response_model=TaskResponse)
async def get_task(
    task_id: str,
    x_user_id: str = Header(..., alias="X-User-ID")
):
    """
    Query a single task status and details.
    Only returns tasks belonging to the requesting user.
    """
    if not x_user_id:
        raise HTTPException(status_code=400, detail="X-User-ID header is required")

    task = await storage.get_task(x_user_id, task_id)
    if not task:
        raise HTTPException(
            status_code=404,
            detail=f"Task {task_id} not found for user {x_user_id}"
        )

    return TaskResponse(
        task_id=task.task_id,
        job_id=task.job_id,
        status=task.status,
        processing_type=task.processing_type,
        result_path=task.result_path,
        error_message=task.error_message,
        created_at=task.created_at,
        updated_at=task.updated_at,
        started_at=task.started_at,
        completed_at=task.completed_at
    )
