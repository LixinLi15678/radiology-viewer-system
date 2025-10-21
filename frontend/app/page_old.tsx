'use client';

import { useState } from 'react';
import Header from '@/components/Header';
import ImageViewer from '@/components/ImageViewer';
import JobMonitor from '@/components/JobMonitor';
import { api, JobCreate } from '@/lib/api';

export default function Home() {
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [viewerWindows, setViewerWindows] = useState<Array<{
    id: string;
    imageUrl: string;
    imageType: 'png' | 'jpg' | 'dicom' | 'nifti';
    title: string;
  }>>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleCreateDemoJob = async () => {
    setIsSubmitting(true);
    try {
      const jobCreate: JobCreate = {
        tasks: [
          {
            image_path: 'demo_image_1.png',
            processing_type: 'gaussian_blur',
            parameters: { sigma: 2.0 },
          },
          {
            image_path: 'demo_image_2.png',
            processing_type: 'resize',
            parameters: { width: 128, height: 128 },
          },
          {
            image_path: 'demo_image_3.png',
            processing_type: 'fake_mask',
            parameters: {},
          },
        ],
      };

      const job = await api.createJob(jobCreate);
      setActiveJobId(job.job_id);
    } catch (error) {
      console.error('Failed to create job:', error);
      alert('Failed to create job. Please make sure the backend is running.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddViewer = () => {
    const newWindow = {
      id: `viewer-${Date.now()}`,
      imageUrl: 'https://via.placeholder.com/512x512.png?text=Medical+Image',
      imageType: 'png' as const,
      title: `Viewer ${viewerWindows.length + 1}`,
    };
    setViewerWindows([...viewerWindows, newWindow]);
  };

  const handleRemoveViewer = (id: string) => {
    setViewerWindows(viewerWindows.filter(w => w.id !== id));
  };

  return (
    <div className="min-h-screen bg-penn-light">
      <Header />

      <main className="container mx-auto px-4 py-8">
        {/* Welcome Section */}
        <div className="bg-white rounded-lg shadow-md p-6 mb-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-3">
            Multi-Modal Image Viewer System
          </h2>
          <p className="text-gray-600 mb-4">
            Upload and view medical images in multiple formats including 2D DICOM, PNG/JPG,
            and 3D NIfTI files. Process images with various operations and track progress in real-time.
          </p>
          <div className="flex gap-4">
            <button
              onClick={handleCreateDemoJob}
              disabled={isSubmitting}
              className="bg-penn-maroon text-white px-6 py-2 rounded-lg hover:bg-opacity-90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? 'Creating Job...' : 'Create Demo Processing Job'}
            </button>
            <button
              onClick={handleAddViewer}
              className="bg-penn-dark-blue text-white px-6 py-2 rounded-lg hover:bg-opacity-90 transition-colors"
            >
              Add Image Viewer Window
            </button>
          </div>
        </div>

        {/* Job Monitor */}
        {activeJobId && (
          <div className="mb-8">
            <JobMonitor jobId={activeJobId} />
          </div>
        )}

        {/* Image Viewers Grid */}
        {viewerWindows.length > 0 && (
          <div className="mb-8">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-bold text-gray-900">Image Viewers</h3>
              <p className="text-sm text-gray-600">
                {viewerWindows.length} window{viewerWindows.length !== 1 ? 's' : ''} open
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {viewerWindows.map((window) => (
                <div key={window.id} className="relative">
                  <button
                    onClick={() => handleRemoveViewer(window.id)}
                    className="absolute top-2 right-2 z-10 bg-red-500 text-white w-6 h-6 rounded-full hover:bg-red-600 transition-colors flex items-center justify-center text-sm"
                  >
                    ×
                  </button>
                  <div className="h-96">
                    <ImageViewer
                      imageUrl={window.imageUrl}
                      imageType={window.imageType}
                      title={window.title}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Features Section */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white rounded-lg shadow-md p-6">
            <div className="text-penn-maroon text-3xl mb-3">🖼️</div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Multi-Format Support</h3>
            <p className="text-gray-600 text-sm">
              View 2D DICOM (.dcm), standard images (PNG/JPG), and 3D NIfTI (.nii/.nii.gz) files
              in the same interface.
            </p>
          </div>

          <div className="bg-white rounded-lg shadow-md p-6">
            <div className="text-penn-maroon text-3xl mb-3">⚡</div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Async Processing</h3>
            <p className="text-gray-600 text-sm">
              Submit batch image processing jobs with Gaussian blur, resize, and segmentation
              operations tracked in real-time.
            </p>
          </div>

          <div className="bg-white rounded-lg shadow-md p-6">
            <div className="text-penn-maroon text-3xl mb-3">🔒</div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">User Isolation</h3>
            <p className="text-gray-600 text-sm">
              Each session is isolated with a unique user ID. Your data and processing jobs
              are completely separate from other users.
            </p>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-penn-maroon text-white mt-12">
        <div className="container mx-auto px-4 py-6">
          <div className="text-center">
            <p className="text-sm opacity-90">
              © 2025 UPenn Tissue Lab | Radiology Image Viewer System
            </p>
            <p className="text-xs opacity-75 mt-1">
              Built with Next.js & FastAPI
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
