import asyncio
import os
from typing import Dict, List, Set, Optional
from collections import defaultdict, deque
from datetime import datetime
import networkx as nx

from app.models.workflow import (
    Workflow,
    WorkflowNodeExecution,
    WorkflowEdge,
    WorkflowStatus,
    WorkflowNodeStatus,
    WorkflowNodeType
)
from app.workers.image_processor import ImageProcessor


class WorkflowExecutor:
    """
    Executes workflow DAGs with support for:
    - Topological ordering (respect dependencies)
    - Parallel execution of independent nodes
    - Error propagation and skipping dependent nodes on failure
    - Real-time status tracking
    """

    def __init__(self, output_dir: str = "processed_images"):
        self.output_dir = output_dir
        self.processor = ImageProcessor(output_dir=output_dir)
        os.makedirs(output_dir, exist_ok=True)

    def _build_graph(self, nodes: List[WorkflowNodeExecution], edges: List[WorkflowEdge]) -> nx.DiGraph:
        """Build a NetworkX directed graph from workflow nodes and edges"""
        graph = nx.DiGraph()

        # Add nodes
        for node in nodes:
            graph.add_node(node.node_id, data=node)

        # Add edges
        for edge in edges:
            graph.add_edge(edge.source_node_id, edge.target_node_id)

        return graph

    def _validate_dag(self, graph: nx.DiGraph) -> None:
        """Validate that the graph is a valid DAG (no cycles)"""
        if not nx.is_directed_acyclic_graph(graph):
            cycles = list(nx.simple_cycles(graph))
            raise ValueError(f"Workflow contains cycles: {cycles}")

    def _get_execution_levels(self, graph: nx.DiGraph) -> List[List[str]]:
        """
        Get execution levels using topological sorting.
        Nodes at the same level can be executed in parallel.

        Returns:
            List of levels, where each level is a list of node IDs that can run in parallel
        """
        # Calculate in-degree for each node
        in_degree = {node: graph.in_degree(node) for node in graph.nodes()}

        levels = []
        processed = set()

        while len(processed) < len(graph.nodes()):
            # Find all nodes with in-degree 0 (considering already processed nodes)
            current_level = []
            for node in graph.nodes():
                if node in processed:
                    continue
                # Check if all dependencies are processed
                dependencies = list(graph.predecessors(node))
                if all(dep in processed for dep in dependencies):
                    current_level.append(node)

            if not current_level:
                # This should not happen if graph is a valid DAG
                remaining = set(graph.nodes()) - processed
                raise ValueError(f"Unable to find next execution level. Remaining nodes: {remaining}")

            levels.append(current_level)
            processed.update(current_level)

        return levels

    async def _execute_node(
        self,
        node: WorkflowNodeExecution,
        input_path: str,
        user_id: str,
        workflow_id: str
    ) -> Dict[str, any]:
        """
        Execute a single workflow node.

        Returns:
            Dict with 'status', 'result_path', and 'error_message'
        """
        try:
            # Update node status to RUNNING
            node.status = WorkflowNodeStatus.RUNNING
            node.started_at = datetime.utcnow()

            # Create output path
            user_output_dir = os.path.join(self.output_dir, user_id, workflow_id)
            os.makedirs(user_output_dir, exist_ok=True)

            output_filename = f"{node.node_id}_{node.node_type.value}.png"
            output_path = os.path.join(user_output_dir, output_filename)

            # Execute processing operation
            loop = asyncio.get_event_loop()
            await loop.run_in_executor(
                None,
                self.processor._process_sync,
                input_path,
                WorkflowNodeType(node.node_type),
                node.parameters,
                output_path
            )

            # Simulate some processing time
            await asyncio.sleep(0.3)

            return {
                'status': WorkflowNodeStatus.SUCCEEDED,
                'result_path': output_path,
                'error_message': None
            }

        except Exception as e:
            return {
                'status': WorkflowNodeStatus.FAILED,
                'result_path': None,
                'error_message': str(e)
            }

    async def execute_workflow(
        self,
        workflow: Workflow,
        storage_update_callback: Optional[callable] = None
    ) -> Workflow:
        """
        Execute a complete workflow DAG.

        Args:
            workflow: The workflow to execute
            storage_update_callback: Optional async callback to update storage after each node

        Returns:
            Updated workflow with execution results
        """
        try:
            # Mark workflow as running
            workflow.status = WorkflowStatus.RUNNING
            workflow.started_at = datetime.utcnow()

            # Build dependency graph
            graph = self._build_graph(workflow.nodes, workflow.edges)

            # Validate DAG
            self._validate_dag(graph)

            # Get execution levels for parallel processing
            levels = self._get_execution_levels(graph)

            # Track node outputs (node_id -> output_path)
            node_outputs: Dict[str, str] = {}

            # Track failed nodes
            failed_nodes: Set[str] = set()

            # Execute level by level
            for level_idx, level_nodes in enumerate(levels):
                print(f"Executing level {level_idx + 1}/{len(levels)}: {level_nodes}")

                # Prepare tasks for parallel execution
                tasks = []
                node_id_to_node = {}

                for node_id in level_nodes:
                    node = graph.nodes[node_id]['data']

                    # Check if any dependencies failed
                    dependencies = list(graph.predecessors(node_id))
                    if any(dep in failed_nodes for dep in dependencies):
                        # Skip this node
                        node.status = WorkflowNodeStatus.SKIPPED
                        node.error_message = "Skipped due to upstream failure"
                        failed_nodes.add(node_id)
                        continue

                    # Determine input path
                    # If node has dependencies, use output from immediate predecessor
                    # If multiple dependencies, use the last one (could be enhanced)
                    if dependencies:
                        # Use the output from the first dependency
                        input_path = node_outputs.get(dependencies[0], workflow.image_path)
                    else:
                        # Root node - use original image
                        input_path = workflow.image_path

                    # Create task
                    task = self._execute_node(node, input_path, workflow.user_id, workflow.workflow_id)
                    tasks.append(task)
                    node_id_to_node[node_id] = node

                # Execute nodes in parallel
                if tasks:
                    results = await asyncio.gather(*tasks, return_exceptions=True)

                    # Process results
                    for (node_id, node), result in zip(node_id_to_node.items(), results):
                        if isinstance(result, Exception):
                            node.status = WorkflowNodeStatus.FAILED
                            node.error_message = str(result)
                            failed_nodes.add(node_id)
                        else:
                            node.status = result['status']
                            node.result_path = result['result_path']
                            node.error_message = result['error_message']

                            if result['status'] == WorkflowNodeStatus.SUCCEEDED:
                                node_outputs[node_id] = result['result_path']
                            else:
                                failed_nodes.add(node_id)

                        node.completed_at = datetime.utcnow()

                        # Update statistics
                        if node.status == WorkflowNodeStatus.SUCCEEDED:
                            workflow.completed_nodes += 1
                        elif node.status == WorkflowNodeStatus.FAILED:
                            workflow.failed_nodes += 1

                # Call storage update callback if provided
                if storage_update_callback:
                    await storage_update_callback(workflow)

            # Determine final workflow status
            if workflow.failed_nodes == 0:
                workflow.status = WorkflowStatus.SUCCEEDED
            elif workflow.completed_nodes > 0:
                workflow.status = WorkflowStatus.PARTIAL
            else:
                workflow.status = WorkflowStatus.FAILED

            workflow.completed_at = datetime.utcnow()

            # Find leaf nodes (nodes with no outgoing edges) for final output
            leaf_nodes = [node_id for node_id in graph.nodes() if graph.out_degree(node_id) == 0]
            if leaf_nodes and leaf_nodes[0] in node_outputs:
                workflow.final_output_path = node_outputs[leaf_nodes[0]]

            return workflow

        except Exception as e:
            workflow.status = WorkflowStatus.FAILED
            workflow.completed_at = datetime.utcnow()
            # You might want to log this error or add it to workflow metadata
            print(f"Workflow execution error: {str(e)}")
            return workflow


# Global executor instance
workflow_executor = WorkflowExecutor()
