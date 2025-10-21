'use client';

import React, { useEffect, useState } from 'react';

// Simple Card components
const Card: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <div className={`bg-white rounded-lg shadow-md ${className}`}>{children}</div>
);

const CardHeader: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => <div className={`px-6 py-4 border-b ${className}`}>{children}</div>;

const CardTitle: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => <h3 className={`font-semibold ${className}`}>{children}</h3>;

const CardContent: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => <div className={`px-6 py-4 ${className}`}>{children}</div>;

interface MetricsStats {
  queue_depth: number;
  active_tasks: number;
  per_user: {
    [userId: string]: {
      queue: number;
      active: number;
    };
  };
}

interface MetricPoint {
  timestamp: number;
  value: number;
}

interface MetricsHistory {
  queue_depth: MetricPoint[];
  active_tasks: MetricPoint[];
  latency_avg: MetricPoint[];
  success_rate: MetricPoint[];
}

const MetricsDashboard: React.FC = () => {
  const [stats, setStats] = useState<MetricsStats | null>(null);
  const [history, setHistory] = useState<MetricsHistory>({
    queue_depth: [],
    active_tasks: [],
    latency_avg: [],
    success_rate: [],
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchMetrics = async () => {
      try {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
        const response = await fetch(`${apiUrl}/metrics/stats`);

        if (!response.ok) {
          throw new Error(`Failed to fetch metrics: ${response.statusText}`);
        }

        const data: MetricsStats = await response.json();
        setStats(data);
        setError(null);

        // Update history (keep last 60 data points = 1 minute with 1s interval)
        const now = Date.now();
        setHistory((prev) => ({
          queue_depth: [
            ...prev.queue_depth.slice(-59),
            { timestamp: now, value: data.queue_depth },
          ],
          active_tasks: [
            ...prev.active_tasks.slice(-59),
            { timestamp: now, value: data.active_tasks },
          ],
          latency_avg: prev.latency_avg, // Would need backend endpoint for this
          success_rate: prev.success_rate, // Would need backend endpoint for this
        }));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error');
        console.error('Error fetching metrics:', err);
      }
    };

    // Initial fetch
    fetchMetrics();

    // Poll every second
    const interval = setInterval(fetchMetrics, 1000);

    return () => clearInterval(interval);
  }, []);

  const renderSparkline = (data: MetricPoint[], color: string) => {
    if (data.length < 2) return null;

    const max = Math.max(...data.map((d) => d.value), 1);
    const min = Math.min(...data.map((d) => d.value), 0);
    const range = max - min || 1;

    const points = data.map((point, index) => {
      const x = (index / (data.length - 1)) * 100;
      const y = 100 - ((point.value - min) / range) * 100;
      return `${x},${y}`;
    });

    return (
      <svg
        viewBox="0 0 100 30"
        className="w-full h-12"
        preserveAspectRatio="none"
      >
        <polyline
          points={points.join(' ')}
          fill="none"
          stroke={color}
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  };

  if (error) {
    return (
      <Card className="border-red-200 bg-red-50">
        <CardHeader>
          <CardTitle className="text-red-700">Metrics Error</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-red-600">{error}</p>
          <p className="text-sm text-gray-600 mt-2">
            Make sure the backend is running and accessible.
          </p>
        </CardContent>
      </Card>
    );
  }

  if (!stats) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Loading Metrics...</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="animate-pulse space-y-4">
            <div className="h-4 bg-gray-200 rounded w-3/4"></div>
            <div className="h-4 bg-gray-200 rounded w-1/2"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-4">
        {/* Queue Depth */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">
              Queue Depth
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline justify-between">
              <div className="text-3xl font-bold text-blue-600">
                {stats.queue_depth}
              </div>
              <div className="text-sm text-gray-500">pending tasks</div>
            </div>
            <div className="mt-2">
              {renderSparkline(history.queue_depth, '#2563eb')}
            </div>
          </CardContent>
        </Card>

        {/* Active Tasks */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">
              Active Workers
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline justify-between">
              <div className="text-3xl font-bold text-green-600">
                {stats.active_tasks}
              </div>
              <div className="text-sm text-gray-500">running tasks</div>
            </div>
            <div className="mt-2">
              {renderSparkline(history.active_tasks, '#16a34a')}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Per-User Breakdown */}
      {Object.keys(stats.per_user).length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium text-gray-600">
              Per-User Metrics
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {Object.entries(stats.per_user).map(([userId, userStats]) => (
                <div
                  key={userId}
                  className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                >
                  <div className="flex-1">
                    <div className="text-sm font-medium text-gray-700">
                      User: {userId.substring(0, 8)}...
                    </div>
                  </div>
                  <div className="flex gap-4 text-sm">
                    <div className="text-center">
                      <div className="text-xs text-gray-500">Queue</div>
                      <div className="font-bold text-blue-600">
                        {userStats.queue}
                      </div>
                    </div>
                    <div className="text-center">
                      <div className="text-xs text-gray-500">Active</div>
                      <div className="font-bold text-green-600">
                        {userStats.active}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* System Status Indicator */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium text-gray-600">
            System Status
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2">
            <div
              className={`w-3 h-3 rounded-full ${
                stats.active_tasks > 0 || stats.queue_depth > 0
                  ? 'bg-green-500 animate-pulse'
                  : 'bg-gray-300'
              }`}
            ></div>
            <span className="text-sm">
              {stats.active_tasks > 0 || stats.queue_depth > 0
                ? 'Processing tasks'
                : 'Idle'}
            </span>
          </div>
          <div className="mt-3 text-xs text-gray-500 space-y-1">
            <div>
              Total Queue: {stats.queue_depth} | Active: {stats.active_tasks}
            </div>
            <div>
              Max Concurrent Workers: 5 (configured via Semaphore)
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Info Card */}
      <Card className="border-blue-200 bg-blue-50">
        <CardContent className="pt-4">
          <p className="text-sm text-blue-800">
            <strong>Metrics Information:</strong> This dashboard displays
            real-time metrics collected via Prometheus. Queue depth shows
            pending tasks, Active workers shows currently processing tasks. Data
            updates every second.
          </p>
          <p className="text-xs text-blue-600 mt-2">
            Access Prometheus metrics at:{' '}
            <code className="bg-blue-100 px-1 py-0.5 rounded">
              GET /metrics
            </code>
          </p>
        </CardContent>
      </Card>
    </div>
  );
};

export default MetricsDashboard;
