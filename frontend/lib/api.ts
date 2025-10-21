import axios from 'axios';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export interface Task {
  image_path: string;
  processing_type: 'gaussian_blur' | 'resize' | 'fake_mask';
  parameters: Record<string, any>;
}

export interface JobCreate {
  tasks: Task[];
}

export interface TaskStatus {
  task_id: string;
  job_id: string;
  status: 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED';
  processing_type: string;
  result_path: string | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
  started_at: string | null;
  completed_at: string | null;
}

export interface JobStatus {
  job_id: string;
  status: 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'PARTIAL';
  total_tasks: number;
  completed_tasks: number;
  failed_tasks: number;
  created_at: string;
  updated_at: string;
}

export interface JobDetail extends JobStatus {
  tasks: TaskStatus[];
  user_id: string;
}

// Workflow types
export interface WorkflowNode {
  node_id: string;
  node_type: 'gaussian_blur' | 'resize' | 'fake_mask';
  parameters: Record<string, any>;
  position: { x: number; y: number };
}

export interface WorkflowEdge {
  source_node_id: string;
  target_node_id: string;
}

export interface WorkflowCreate {
  name: string;
  image_path: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

export interface WorkflowNodeExecution extends WorkflowNode {
  status: 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'SKIPPED';
  result_path: string | null;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  depends_on: string[];
}

export interface Workflow {
  workflow_id: string;
  user_id: string;
  name: string;
  image_path: string;
  status: 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'PARTIAL';
  nodes: WorkflowNodeExecution[];
  edges: WorkflowEdge[];
  created_at: string;
  updated_at: string;
  started_at: string | null;
  completed_at: string | null;
  total_nodes: number;
  completed_nodes: number;
  failed_nodes: number;
  final_output_path: string | null;
}

export interface WorkflowResponse {
  workflow_id: string;
  name: string;
  status: 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'PARTIAL';
  total_nodes: number;
  completed_nodes: number;
  failed_nodes: number;
  created_at: string;
  updated_at: string;
  final_output_path: string | null;
}

// Get user ID from localStorage or generate one
export const getUserId = (): string => {
  if (typeof window === 'undefined') return 'default-user';

  let userId = localStorage.getItem('userId');
  if (!userId) {
    userId = `user-${Math.random().toString(36).substring(2, 15)}`;
    localStorage.setItem('userId', userId);
  }
  return userId;
};

// Create axios instance with user ID header
const createApiClient = () => {
  const client = axios.create({
    baseURL: API_BASE_URL,
  });

  client.interceptors.request.use((config) => {
    const userId = getUserId();
    config.headers['X-User-ID'] = userId;
    return config;
  });

  return client;
};

const apiClient = createApiClient();

export const api = {
  // Create a new job
  createJob: async (jobCreate: JobCreate): Promise<JobStatus> => {
    const response = await apiClient.post('/jobs', jobCreate);
    return response.data;
  },

  // Get job status
  getJob: async (jobId: string): Promise<JobDetail> => {
    const response = await apiClient.get(`/jobs/${jobId}`);
    return response.data;
  },

  // List all jobs for current user
  listJobs: async (): Promise<JobStatus[]> => {
    const response = await apiClient.get('/jobs');
    return response.data;
  },

  // Get task status
  getTask: async (taskId: string): Promise<TaskStatus> => {
    const response = await apiClient.get(`/tasks/${taskId}`);
    return response.data;
  },

  // Upload file
  uploadFile: async (formData: FormData): Promise<{ file_url: string; file_path: string }> => {
    const response = await apiClient.post('/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  },

  // Workflow APIs
  createWorkflow: async (workflowCreate: WorkflowCreate): Promise<WorkflowResponse> => {
    const response = await apiClient.post('/workflows', workflowCreate);
    return response.data;
  },

  getWorkflow: async (workflowId: string): Promise<Workflow> => {
    const response = await apiClient.get(`/workflows/${workflowId}`);
    return response.data;
  },

  listWorkflows: async (): Promise<WorkflowResponse[]> => {
    const response = await apiClient.get('/workflows');
    return response.data;
  },

  deleteWorkflow: async (workflowId: string): Promise<void> => {
    await apiClient.delete(`/workflows/${workflowId}`);
  },
};
