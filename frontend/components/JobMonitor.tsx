'use client';

import { useEffect, useState } from 'react';
import { api, JobDetail, TaskStatus } from '@/lib/api';

interface JobMonitorProps {
  jobId: string;
  onComplete?: () => void;
  onViewResult?: (resultUrl: string, fileName: string) => void;
}

const statusColors = {
  PENDING: 'bg-gray-200 text-gray-700',
  RUNNING: 'bg-blue-100 text-blue-700',
  SUCCEEDED: 'bg-green-100 text-green-700',
  FAILED: 'bg-red-100 text-red-700',
  PARTIAL: 'bg-yellow-100 text-yellow-700',
};

const statusIcons = {
  PENDING: '⏳',
  RUNNING: '🔄',
  SUCCEEDED: '✅',
  FAILED: '❌',
  PARTIAL: '⚠️',
};

export default function JobMonitor({ jobId, onComplete, onViewResult }: JobMonitorProps) {
  const [job, setJob] = useState<JobDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let intervalId: NodeJS.Timeout;

    const fetchJob = async () => {
      try {
        const jobData = await api.getJob(jobId);
        setJob(jobData);
        setLoading(false);
        setError(null);

        // Stop polling if job is complete
        if (['SUCCEEDED', 'FAILED', 'PARTIAL'].includes(jobData.status)) {
          if (intervalId) clearInterval(intervalId);
          if (onComplete) onComplete();
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch job');
        setLoading(false);
      }
    };

    // Initial fetch
    fetchJob();

    // Poll every 2 seconds
    intervalId = setInterval(fetchJob, 2000);

    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [jobId, onComplete]);

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow-md p-6">
        <div className="animate-pulse">
          <div className="h-4 bg-gray-200 rounded w-1/4 mb-4"></div>
          <div className="h-2 bg-gray-200 rounded w-full mb-2"></div>
          <div className="h-2 bg-gray-200 rounded w-3/4"></div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 text-red-700 rounded-lg shadow-md p-6">
        <p className="font-semibold mb-2">Error Loading Job</p>
        <p className="text-sm">{error}</p>
      </div>
    );
  }

  if (!job) return null;

  const progress = job.total_tasks > 0
    ? ((job.completed_tasks + job.failed_tasks) / job.total_tasks) * 100
    : 0;

  return (
    <div className="bg-white rounded-xl shadow-sm border border-tissue-border overflow-hidden">
      <div className="bg-gradient-to-r from-tissue-primary to-tissue-secondary text-white px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold">Job Status</h3>
            <p className="text-sm opacity-90">ID: {job.job_id}</p>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-sm font-semibold ${
              statusColors[job.status]
            }`}
          >
            {statusIcons[job.status]} {job.status}
          </span>
        </div>
      </div>

      <div className="p-6">
        <div className="mb-4">
          <div className="flex justify-between text-sm mb-2">
            <span className="text-gray-600">Progress</span>
            <span className="font-semibold text-tissue-dark">
              {job.completed_tasks + job.failed_tasks} / {job.total_tasks}
            </span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2.5">
            <div
              className="bg-gradient-to-r from-tissue-primary to-tissue-accent h-2.5 rounded-full transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 mb-6">
          <div className="text-center p-3 bg-tissue-light rounded-lg border border-tissue-border">
            <p className="text-2xl font-bold text-tissue-dark">{job.total_tasks}</p>
            <p className="text-xs text-gray-600">Total</p>
          </div>
          <div className="text-center p-3 bg-green-50 rounded-lg">
            <p className="text-2xl font-bold text-green-700">{job.completed_tasks}</p>
            <p className="text-xs text-green-600">Completed</p>
          </div>
          <div className="text-center p-3 bg-red-50 rounded-lg">
            <p className="text-2xl font-bold text-red-700">{job.failed_tasks}</p>
            <p className="text-xs text-red-600">Failed</p>
          </div>
        </div>

        <div>
          <h4 className="font-semibold text-gray-900 mb-3">Tasks</h4>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {job.tasks.map((task) => (
              <TaskItem
                key={task.task_id}
                task={task}
                userId={job.user_id}
                onViewResult={onViewResult}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function TaskItem({
  task,
  userId,
  onViewResult,
}: {
  task: TaskStatus;
  userId: string;
  onViewResult?: (resultUrl: string, fileName: string) => void;
}) {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

  const handleViewResult = () => {
    if (task.result_path && onViewResult) {
      const segments = task.result_path.split(/[/\\]/);
      const fileName = segments.pop();
      if (!fileName) {
        return;
      }
      const resultUrl = `${apiUrl}/processed/${userId}/${fileName}`;
      onViewResult(resultUrl, fileName);
    }
  };

  return (
    <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors">
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-900 truncate">
          {task.processing_type.replace(/_/g, ' ').toUpperCase()}
        </p>
        <p className="text-xs text-gray-500 truncate">
          {task.image_path.split('/').pop()}
        </p>
        {task.error_message && (
          <p className="text-xs text-red-600 mt-1">{task.error_message}</p>
        )}
        {task.result_path && (
          <p className="text-xs text-green-600 mt-1">
            ✓ Result ready
          </p>
        )}
      </div>
      <div className="flex items-center gap-2 ml-3">
        {task.status === 'SUCCEEDED' && task.result_path && onViewResult && (
          <button
            onClick={handleViewResult}
            className="px-3 py-1 bg-tissue-primary text-white rounded text-xs font-semibold hover:bg-tissue-secondary transition-colors"
          >
            View Result
          </button>
        )}
        <span
          className={`px-2 py-1 rounded text-xs font-semibold ${
            statusColors[task.status]
          }`}
        >
          {statusIcons[task.status]}
        </span>
      </div>
    </div>
  );
}
