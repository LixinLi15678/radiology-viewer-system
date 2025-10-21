"""
Prometheus metrics for monitoring the radiology image processing system.

Metrics:
- queue_depth: Number of pending tasks waiting to be processed
- worker_active_tasks: Number of tasks currently being processed
- task_latency_seconds: Histogram of task completion times
- task_status_total: Counter of task completions by status (succeeded/failed)
"""

from prometheus_client import Gauge, Histogram, Counter, CollectorRegistry, generate_latest
from typing import Dict
import time
import asyncio


class Metrics:
    """Centralized metrics management for the image processing system"""

    def __init__(self):
        self.registry = CollectorRegistry()

        # Queue depth - number of pending tasks
        self.queue_depth = Gauge(
            'queue_depth',
            'Number of pending tasks in the queue',
            ['user_id'],
            registry=self.registry
        )

        # Active tasks - number of currently running tasks
        self.worker_active_tasks = Gauge(
            'worker_active_tasks',
            'Number of tasks currently being processed',
            ['user_id'],
            registry=self.registry
        )

        # Task latency - histogram of task completion times
        self.task_latency_seconds = Histogram(
            'task_latency_seconds',
            'Task completion time in seconds',
            ['user_id', 'processing_type'],
            buckets=(0.1, 0.5, 1.0, 2.0, 5.0, 10.0, 30.0, 60.0, float('inf')),
            registry=self.registry
        )

        # Task status counter
        self.task_status_total = Counter(
            'task_status_total',
            'Total count of tasks by status',
            ['user_id', 'processing_type', 'status'],
            registry=self.registry
        )

        # Track active task start times for latency calculation
        self._task_start_times: Dict[str, float] = {}

        # Track queue depths per user
        self._queue_depths: Dict[str, int] = {}

        # Track active tasks per user
        self._active_tasks: Dict[str, int] = {}

    def task_started(self, user_id: str, task_id: str):
        """Record when a task starts processing"""
        self._task_start_times[task_id] = time.time()

        # Increment active tasks
        self._active_tasks[user_id] = self._active_tasks.get(user_id, 0) + 1
        self.worker_active_tasks.labels(user_id=user_id).set(self._active_tasks[user_id])

        # Decrement queue depth
        if user_id in self._queue_depths and self._queue_depths[user_id] > 0:
            self._queue_depths[user_id] -= 1
            self.queue_depth.labels(user_id=user_id).set(self._queue_depths[user_id])

    def task_completed(self, user_id: str, task_id: str, processing_type: str, status: str):
        """Record when a task completes (succeeded or failed)"""
        # Calculate and record latency
        if task_id in self._task_start_times:
            latency = time.time() - self._task_start_times[task_id]
            self.task_latency_seconds.labels(
                user_id=user_id,
                processing_type=processing_type
            ).observe(latency)
            del self._task_start_times[task_id]

        # Decrement active tasks
        if user_id in self._active_tasks and self._active_tasks[user_id] > 0:
            self._active_tasks[user_id] -= 1
            self.worker_active_tasks.labels(user_id=user_id).set(self._active_tasks[user_id])

        # Increment status counter
        self.task_status_total.labels(
            user_id=user_id,
            processing_type=processing_type,
            status=status
        ).inc()

    def task_queued(self, user_id: str):
        """Record when a task is added to the queue"""
        self._queue_depths[user_id] = self._queue_depths.get(user_id, 0) + 1
        self.queue_depth.labels(user_id=user_id).set(self._queue_depths[user_id])

    def get_metrics_text(self) -> bytes:
        """Generate Prometheus metrics text format"""
        return generate_latest(self.registry)

    def get_current_stats(self) -> dict:
        """Get current statistics for dashboard (JSON format)"""
        total_queue = sum(self._queue_depths.values())
        total_active = sum(self._active_tasks.values())

        return {
            'queue_depth': total_queue,
            'active_tasks': total_active,
            'per_user': {
                user_id: {
                    'queue': self._queue_depths.get(user_id, 0),
                    'active': self._active_tasks.get(user_id, 0)
                }
                for user_id in set(list(self._queue_depths.keys()) + list(self._active_tasks.keys()))
            }
        }


# Global metrics instance
metrics = Metrics()

# Export individual metrics for convenience
queue_depth = metrics.queue_depth
worker_active_tasks = metrics.worker_active_tasks
task_latency_seconds = metrics.task_latency_seconds
task_status_total = metrics.task_status_total
