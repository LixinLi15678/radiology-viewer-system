'use client';

import { useCallback, useState, useEffect } from 'react';
import ReactFlow, {
  Node,
  Edge,
  addEdge,
  Background,
  Controls,
  MiniMap,
  Connection,
  useNodesState,
  useEdgesState,
  MarkerType,
  Panel,
} from 'reactflow';
import 'reactflow/dist/style.css';
import { api, WorkflowCreate, Workflow, WorkflowResponse } from '@/lib/api';

// Node types for different processing operations
const NODE_TYPES = [
  { type: 'gaussian_blur', label: 'Gaussian Blur', color: '#60a5fa' },
  { type: 'resize', label: 'Resize', color: '#34d399' },
  { type: 'fake_mask', label: 'Segment', color: '#f472b6' },
];

// Default parameters for each node type
const DEFAULT_PARAMETERS: Record<string, any> = {
  gaussian_blur: { sigma: 2.0 },
  resize: { width: 256, height: 256 },
  fake_mask: {},
};

interface WorkflowBuilderProps {
  imagePath?: string;
  onWorkflowCreated?: (workflowId: string) => void;
}

export default function WorkflowBuilder({ imagePath, onWorkflowCreated }: WorkflowBuilderProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [workflowName, setWorkflowName] = useState('My Workflow');
  const [selectedImagePath, setSelectedImagePath] = useState(imagePath || '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [currentWorkflow, setCurrentWorkflow] = useState<Workflow | null>(null);
  const [nodeIdCounter, setNodeIdCounter] = useState(1);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [nodeParameters, setNodeParameters] = useState<Record<string, any>>({});

  // Update selected image path when prop changes
  useEffect(() => {
    if (imagePath) {
      setSelectedImagePath(imagePath);
    }
  }, [imagePath]);

  // Handle edge connection
  const onConnect = useCallback(
    (params: Connection) => {
      setEdges((eds) =>
        addEdge(
          {
            ...params,
            markerEnd: { type: MarkerType.ArrowClosed },
            style: { strokeWidth: 2 },
          },
          eds
        )
      );
    },
    [setEdges]
  );

  // Add a new node to the canvas
  const addNode = useCallback(
    (nodeType: string) => {
      const nodeId = `${nodeType}_${nodeIdCounter}`;
      const newNode: Node = {
        id: nodeId,
        type: 'default',
        position: { x: Math.random() * 400, y: Math.random() * 300 },
        data: {
          label: (
            <div className="px-4 py-2 text-center">
              <div className="font-semibold">
                {NODE_TYPES.find((t) => t.type === nodeType)?.label}
              </div>
              <div className="text-xs text-gray-500 mt-1">{nodeId}</div>
            </div>
          ),
          nodeType,
        },
        style: {
          background: NODE_TYPES.find((t) => t.type === nodeType)?.color,
          color: 'white',
          border: '2px solid #1e293b',
          borderRadius: '8px',
          padding: 0,
        },
      };

      setNodes((nds) => [...nds, newNode]);
      setNodeParameters((prev) => ({
        ...prev,
        [nodeId]: { ...DEFAULT_PARAMETERS[nodeType] },
      }));
      setNodeIdCounter((c) => c + 1);
    },
    [nodeIdCounter, setNodes]
  );

  // Submit workflow to backend
  const submitWorkflow = async () => {
    if (!selectedImagePath) {
      alert('Please select an image first');
      return;
    }

    if (nodes.length === 0) {
      alert('Please add at least one processing node');
      return;
    }

    setIsSubmitting(true);

    try {
      // Convert React Flow nodes and edges to workflow format
      const workflowNodes = nodes.map((node) => ({
        node_id: node.id,
        node_type: node.data.nodeType as 'gaussian_blur' | 'resize' | 'fake_mask',
        parameters: nodeParameters[node.id] || DEFAULT_PARAMETERS[node.data.nodeType] || {},
        position: { x: node.position.x, y: node.position.y },
      }));

      const workflowEdges = edges.map((edge) => ({
        source_node_id: edge.source,
        target_node_id: edge.target,
      }));

      const workflowCreate: WorkflowCreate = {
        name: workflowName,
        image_path: selectedImagePath,
        nodes: workflowNodes,
        edges: workflowEdges,
      };

      // Submit to API
      const response = await api.createWorkflow(workflowCreate);
      console.log('Workflow created:', response);

      // Start polling for status
      pollWorkflowStatus(response.workflow_id);

      if (onWorkflowCreated) {
        onWorkflowCreated(response.workflow_id);
      }
    } catch (error: any) {
      console.error('Failed to create workflow:', error);
      alert(`Failed to create workflow: ${error.response?.data?.detail || error.message}`);
      setIsSubmitting(false);
    }
  };

  // Poll workflow status
  const pollWorkflowStatus = async (workflowId: string) => {
    const interval = setInterval(async () => {
      try {
        const workflow = await api.getWorkflow(workflowId);
        setCurrentWorkflow(workflow);

        // Update node colors based on status
        setNodes((nds) =>
          nds.map((node) => {
            const nodeExecution = workflow.nodes.find((n) => n.node_id === node.id);
            if (!nodeExecution) return node;

            let color = '#94a3b8'; // Default gray
            if (nodeExecution.status === 'RUNNING') color = '#fbbf24'; // Yellow
            if (nodeExecution.status === 'SUCCEEDED') color = '#22c55e'; // Green
            if (nodeExecution.status === 'FAILED') color = '#ef4444'; // Red
            if (nodeExecution.status === 'SKIPPED') color = '#64748b'; // Dark gray

            return {
              ...node,
              style: {
                ...node.style,
                background: color,
              },
            };
          })
        );

        // Stop polling if workflow is complete
        if (['SUCCEEDED', 'FAILED', 'PARTIAL'].includes(workflow.status)) {
          clearInterval(interval);
          setIsSubmitting(false);
        }
      } catch (error) {
        console.error('Failed to fetch workflow status:', error);
        clearInterval(interval);
        setIsSubmitting(false);
      }
    }, 1000); // Poll every second
  };

  // Clear canvas
  const clearCanvas = () => {
    setNodes([]);
    setEdges([]);
    setNodeParameters({});
    setCurrentWorkflow(null);
  };

  // Handle node click
  const onNodeClick = useCallback((_event: React.MouseEvent, node: Node) => {
    setSelectedNodeId(node.id);
  }, []);

  // Update node parameters
  const updateNodeParameter = (key: string, value: any) => {
    if (!selectedNodeId) return;

    setNodeParameters((prev) => ({
      ...prev,
      [selectedNodeId]: {
        ...prev[selectedNodeId],
        [key]: value,
      },
    }));
  };

  const selectedNode = nodes.find((n) => n.id === selectedNodeId);
  const selectedNodeType = selectedNode?.data.nodeType;
  const selectedNodeParams = selectedNodeId ? nodeParameters[selectedNodeId] : null;

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="bg-white p-4 border-b flex items-center gap-4 flex-wrap">
        <input
          type="text"
          value={workflowName}
          onChange={(e) => setWorkflowName(e.target.value)}
          className="px-3 py-2 border rounded-md flex-1 min-w-[200px]"
          placeholder="Workflow name"
        />
        <input
          type="text"
          value={selectedImagePath}
          onChange={(e) => setSelectedImagePath(e.target.value)}
          className="px-3 py-2 border rounded-md flex-1 min-w-[200px]"
          placeholder="Image path (e.g., uploads/user123/image.png)"
        />
      </div>

      {/* Node palette */}
      <div className="bg-gray-50 p-3 border-b flex items-center gap-2 flex-wrap">
        <span className="font-semibold text-sm">Add Node:</span>
        {NODE_TYPES.map((nodeType) => (
          <button
            key={nodeType.type}
            onClick={() => addNode(nodeType.type)}
            className="px-4 py-2 rounded-md text-white font-medium hover:opacity-80 transition"
            style={{ backgroundColor: nodeType.color }}
          >
            {nodeType.label}
          </button>
        ))}
        <button
          onClick={clearCanvas}
          className="ml-auto px-4 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700"
        >
          Clear Canvas
        </button>
      </div>

      {/* Main area with React Flow and sidebar */}
      <div className="flex-1 flex overflow-hidden">
        {/* React Flow Canvas */}
        <div className="flex-1 relative">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={onNodeClick}
            fitView
          >
            <Background />
            <Controls />
            <MiniMap />
            <Panel position="top-right" className="bg-white p-3 rounded-md shadow-lg">
              <div className="text-sm">
                <div className="font-semibold mb-2">Workflow Status</div>
                {currentWorkflow ? (
                  <div className="space-y-1">
                    <div>
                      Status:{' '}
                      <span
                        className={`font-medium ${
                          currentWorkflow.status === 'SUCCEEDED'
                            ? 'text-green-600'
                            : currentWorkflow.status === 'FAILED'
                            ? 'text-red-600'
                            : currentWorkflow.status === 'RUNNING'
                            ? 'text-yellow-600'
                            : 'text-gray-600'
                        }`}
                      >
                        {currentWorkflow.status}
                      </span>
                    </div>
                    <div>
                      Progress: {currentWorkflow.completed_nodes}/{currentWorkflow.total_nodes}
                    </div>
                    {currentWorkflow.final_output_path && (
                      <div className="text-xs text-green-600 mt-2">
                        Output: {currentWorkflow.final_output_path}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-gray-500">Not submitted</div>
                )}
              </div>
            </Panel>
          </ReactFlow>
        </div>

        {/* Parameter sidebar */}
        {selectedNode && (
          <div className="w-80 bg-white border-l p-4 overflow-y-auto">
            <h3 className="font-semibold text-lg mb-4">Node Parameters</h3>
            <div className="mb-4">
              <div className="text-sm text-gray-600 mb-2">Node ID: {selectedNodeId}</div>
              <div className="text-sm text-gray-600 mb-2">
                Type: {NODE_TYPES.find((t) => t.type === selectedNodeType)?.label}
              </div>
            </div>

            {selectedNodeType === 'gaussian_blur' && (
              <div>
                <label className="block text-sm font-medium mb-2">Sigma</label>
                <input
                  type="number"
                  step="0.1"
                  value={selectedNodeParams?.sigma || 2.0}
                  onChange={(e) => updateNodeParameter('sigma', parseFloat(e.target.value))}
                  className="w-full px-3 py-2 border rounded-md"
                />
              </div>
            )}

            {selectedNodeType === 'resize' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-sm font-medium mb-2">Width</label>
                  <input
                    type="number"
                    value={selectedNodeParams?.width || 256}
                    onChange={(e) => updateNodeParameter('width', parseInt(e.target.value))}
                    className="w-full px-3 py-2 border rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">Height</label>
                  <input
                    type="number"
                    value={selectedNodeParams?.height || 256}
                    onChange={(e) => updateNodeParameter('height', parseInt(e.target.value))}
                    className="w-full px-3 py-2 border rounded-md"
                  />
                </div>
              </div>
            )}

            {selectedNodeType === 'fake_mask' && (
              <div className="text-sm text-gray-600">No parameters required</div>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="bg-white p-4 border-t flex items-center justify-between">
        <div className="text-sm text-gray-600">
          {nodes.length} nodes, {edges.length} edges
        </div>
        <button
          onClick={submitWorkflow}
          disabled={isSubmitting || !selectedImagePath || nodes.length === 0}
          className="px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed font-medium"
        >
          {isSubmitting ? 'Executing...' : 'Execute Workflow'}
        </button>
      </div>
    </div>
  );
}
