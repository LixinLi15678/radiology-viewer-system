from enum import Enum
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field
from datetime import datetime


class WorkflowNodeType(str, Enum):
    """Types of workflow nodes (processing operations)"""
    GAUSSIAN_BLUR = "gaussian_blur"
    RESIZE = "resize"
    FAKE_MASK = "fake_mask"
    # Can be extended with more processing types


class WorkflowNodeStatus(str, Enum):
    """Status of individual workflow node execution"""
    PENDING = "PENDING"
    RUNNING = "RUNNING"
    SUCCEEDED = "SUCCEEDED"
    FAILED = "FAILED"
    SKIPPED = "SKIPPED"  # Skipped due to upstream failure


class WorkflowStatus(str, Enum):
    """Overall workflow execution status"""
    PENDING = "PENDING"
    RUNNING = "RUNNING"
    SUCCEEDED = "SUCCEEDED"
    FAILED = "FAILED"
    PARTIAL = "PARTIAL"  # Some nodes failed but workflow completed


class WorkflowNodeCreate(BaseModel):
    """Definition of a single workflow node"""
    node_id: str = Field(..., description="Unique identifier for this node")
    node_type: WorkflowNodeType = Field(..., description="Type of processing operation")
    parameters: Dict[str, Any] = Field(default_factory=dict, description="Processing parameters")
    position: Dict[str, float] = Field(
        default_factory=lambda: {"x": 0, "y": 0},
        description="UI position for visualization"
    )


class WorkflowEdge(BaseModel):
    """Edge connecting two workflow nodes (dependency)"""
    source_node_id: str = Field(..., description="Source node ID")
    target_node_id: str = Field(..., description="Target node ID")


class WorkflowCreate(BaseModel):
    """Request to create and execute a workflow"""
    name: str = Field(..., description="Human-readable workflow name")
    image_path: str = Field(..., description="Input image path")
    nodes: List[WorkflowNodeCreate] = Field(..., description="List of processing nodes")
    edges: List[WorkflowEdge] = Field(..., description="List of edges defining dependencies")

    class Config:
        json_schema_extra = {
            "example": {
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
        }


class WorkflowNodeExecution(BaseModel):
    """Execution state of a single node in the workflow"""
    node_id: str
    node_type: WorkflowNodeType
    parameters: Dict[str, Any]
    position: Dict[str, float]
    status: WorkflowNodeStatus
    result_path: Optional[str] = None
    error_message: Optional[str] = None
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    # Dependencies tracking
    depends_on: List[str] = Field(default_factory=list, description="List of node IDs this node depends on")


class Workflow(BaseModel):
    """Complete workflow with execution state"""
    workflow_id: str
    user_id: str
    name: str
    image_path: str
    status: WorkflowStatus
    nodes: List[WorkflowNodeExecution]
    edges: List[WorkflowEdge]
    created_at: datetime
    updated_at: datetime
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None

    # Statistics
    total_nodes: int
    completed_nodes: int
    failed_nodes: int

    # Execution results
    final_output_path: Optional[str] = None  # Output from leaf nodes


class WorkflowResponse(BaseModel):
    """Response for workflow creation/query"""
    workflow_id: str
    name: str
    status: WorkflowStatus
    total_nodes: int
    completed_nodes: int
    failed_nodes: int
    created_at: datetime
    updated_at: datetime
    final_output_path: Optional[str] = None


class WorkflowNodeResponse(BaseModel):
    """Response for individual node status"""
    node_id: str
    node_type: WorkflowNodeType
    status: WorkflowNodeStatus
    result_path: Optional[str]
    error_message: Optional[str]
    started_at: Optional[datetime]
    completed_at: Optional[datetime]
