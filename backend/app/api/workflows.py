from fastapi import APIRouter, Header, HTTPException
from typing import List
import uuid
import asyncio
from datetime import datetime

from app.models.workflow import (
    Workflow,
    WorkflowCreate,
    WorkflowResponse,
    WorkflowNodeExecution,
    WorkflowStatus,
    WorkflowNodeStatus
)
from app.services.storage import storage
from app.services.workflow_executor import workflow_executor


router = APIRouter(prefix="/workflows", tags=["workflows"])


@router.post("", response_model=WorkflowResponse, status_code=201)
async def create_workflow(
    workflow_create: WorkflowCreate,
    x_user_id: str = Header(..., alias="X-User-ID")
):
    """
    Submit a DAG workflow for execution.
    The workflow will be validated, stored, and executed asynchronously.

    Requires X-User-ID header for user isolation.

    Example workflow:
    ```json
    {
      "name": "Blur → Resize → Segment",
      "image_path": "uploads/user123/image.png",
      "nodes": [
        {
          "node_id": "blur1",
          "node_type": "gaussian_blur",
          "parameters": {"sigma": 2.0},
          "position": {"x": 100, "y": 100}
        },
        {
          "node_id": "resize1",
          "node_type": "resize",
          "parameters": {"width": 256, "height": 256},
          "position": {"x": 300, "y": 100}
        },
        {
          "node_id": "segment1",
          "node_type": "fake_mask",
          "parameters": {},
          "position": {"x": 500, "y": 100}
        }
      ],
      "edges": [
        {"source_node_id": "blur1", "target_node_id": "resize1"},
        {"source_node_id": "resize1", "target_node_id": "segment1"}
      ]
    }
    ```
    """
    if not x_user_id:
        raise HTTPException(status_code=400, detail="X-User-ID header is required")

    # Validate unique node IDs
    node_ids = [node.node_id for node in workflow_create.nodes]
    if len(node_ids) != len(set(node_ids)):
        raise HTTPException(status_code=400, detail="Node IDs must be unique")

    # Validate edges reference existing nodes
    for edge in workflow_create.edges:
        if edge.source_node_id not in node_ids:
            raise HTTPException(
                status_code=400,
                detail=f"Edge references non-existent source node: {edge.source_node_id}"
            )
        if edge.target_node_id not in node_ids:
            raise HTTPException(
                status_code=400,
                detail=f"Edge references non-existent target node: {edge.target_node_id}"
            )

    # Create workflow
    workflow_id = str(uuid.uuid4())
    now = datetime.utcnow()

    # Build dependency map (which nodes depend on which)
    dependencies = {node_id: [] for node_id in node_ids}
    for edge in workflow_create.edges:
        dependencies[edge.target_node_id].append(edge.source_node_id)

    # Create node executions
    node_executions = []
    for node_create in workflow_create.nodes:
        node_execution = WorkflowNodeExecution(
            node_id=node_create.node_id,
            node_type=node_create.node_type,
            parameters=node_create.parameters,
            position=node_create.position,
            status=WorkflowNodeStatus.PENDING,
            depends_on=dependencies[node_create.node_id]
        )
        node_executions.append(node_execution)

    # Create workflow
    workflow = Workflow(
        workflow_id=workflow_id,
        user_id=x_user_id,
        name=workflow_create.name,
        image_path=workflow_create.image_path,
        status=WorkflowStatus.PENDING,
        nodes=node_executions,
        edges=workflow_create.edges,
        created_at=now,
        updated_at=now,
        total_nodes=len(node_executions),
        completed_nodes=0,
        failed_nodes=0
    )

    # Store workflow
    await storage.create_workflow(x_user_id, workflow)

    # Execute workflow asynchronously
    async def execute_and_update():
        """Execute workflow and update storage"""
        try:
            # Define callback to update storage after each node execution
            async def update_callback(updated_workflow: Workflow):
                updated_workflow.updated_at = datetime.utcnow()
                await storage.update_workflow(x_user_id, updated_workflow)

            # Execute workflow
            result = await workflow_executor.execute_workflow(workflow, update_callback)

            # Final update
            result.updated_at = datetime.utcnow()
            await storage.update_workflow(x_user_id, result)

        except Exception as e:
            # Handle execution errors
            workflow.status = WorkflowStatus.FAILED
            workflow.updated_at = datetime.utcnow()
            await storage.update_workflow(x_user_id, workflow)
            print(f"Workflow execution error: {str(e)}")

    # Schedule execution in background
    asyncio.create_task(execute_and_update())

    return WorkflowResponse(
        workflow_id=workflow.workflow_id,
        name=workflow.name,
        status=workflow.status,
        total_nodes=workflow.total_nodes,
        completed_nodes=workflow.completed_nodes,
        failed_nodes=workflow.failed_nodes,
        created_at=workflow.created_at,
        updated_at=workflow.updated_at,
        final_output_path=workflow.final_output_path
    )


@router.get("/{workflow_id}", response_model=Workflow)
async def get_workflow(
    workflow_id: str,
    x_user_id: str = Header(..., alias="X-User-ID")
):
    """
    Query workflow status and execution details.
    Returns complete workflow state including all node statuses.

    Only returns workflows belonging to the requesting user.
    """
    if not x_user_id:
        raise HTTPException(status_code=400, detail="X-User-ID header is required")

    workflow = await storage.get_workflow(x_user_id, workflow_id)
    if not workflow:
        raise HTTPException(
            status_code=404,
            detail=f"Workflow {workflow_id} not found for user {x_user_id}"
        )

    return workflow


@router.get("", response_model=List[WorkflowResponse])
async def list_workflows(
    x_user_id: str = Header(..., alias="X-User-ID")
):
    """
    List all workflows for the requesting user.
    Returns summary information for each workflow.
    """
    if not x_user_id:
        raise HTTPException(status_code=400, detail="X-User-ID header is required")

    workflows = await storage.list_user_workflows(x_user_id)

    return [
        WorkflowResponse(
            workflow_id=wf.workflow_id,
            name=wf.name,
            status=wf.status,
            total_nodes=wf.total_nodes,
            completed_nodes=wf.completed_nodes,
            failed_nodes=wf.failed_nodes,
            created_at=wf.created_at,
            updated_at=wf.updated_at,
            final_output_path=wf.final_output_path
        )
        for wf in workflows
    ]


@router.delete("/{workflow_id}", status_code=204)
async def delete_workflow(
    workflow_id: str,
    x_user_id: str = Header(..., alias="X-User-ID")
):
    """
    Delete a workflow and its execution results.
    Only allows deletion of workflows belonging to the requesting user.
    """
    if not x_user_id:
        raise HTTPException(status_code=400, detail="X-User-ID header is required")

    success = await storage.delete_workflow(x_user_id, workflow_id)
    if not success:
        raise HTTPException(
            status_code=404,
            detail=f"Workflow {workflow_id} not found for user {x_user_id}"
        )

    return None
