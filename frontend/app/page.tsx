'use client';

import { useState } from 'react';
import Header from '@/components/Header';
import ImageViewer from '@/components/ImageViewer';
import JobMonitor from '@/components/JobMonitor';
import FileUpload from '@/components/FileUpload';
import ProcessingJobBuilder from '@/components/ProcessingJobBuilder';
import { api, JobCreate } from '@/lib/api';

export default function Home() {
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [viewerWindows, setViewerWindows] = useState<Array<{
    id: string;
    imageUrl: string;
    imageType: 'png' | 'jpg' | 'dicom' | 'nifti';
    title: string;
  }>>([]);
  const [uploadedFiles, setUploadedFiles] = useState<Array<{
    filePath: string;
    fileName: string;
    fileType: 'png' | 'jpg' | 'dicom' | 'nifti';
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

  const handleFileUploaded = (fileUrl: string, fileType: 'png' | 'jpg' | 'dicom' | 'nifti', fileName: string, filePath: string) => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

    // Add to uploaded files list for processing
    setUploadedFiles([...uploadedFiles, { filePath, fileName, fileType }]);

    // Add viewer window
    const newWindow = {
      id: `viewer-${Date.now()}`,
      imageUrl: `${apiUrl}${fileUrl}`,
      imageType: fileType,
      title: fileName,
    };
    setViewerWindows([...viewerWindows, newWindow]);
  };

  const handleJobCreated = (jobId: string) => {
    setActiveJobId(jobId);
  };

  const handleViewResult = (resultUrl: string, fileName: string) => {
    const newWindow = {
      id: `result-${Date.now()}`,
      imageUrl: resultUrl,
      imageType: 'png' as const,
      title: `Result: ${fileName}`,
    };
    setViewerWindows([...viewerWindows, newWindow]);
  };

  const handleRemoveViewer = (id: string) => {
    setViewerWindows(viewerWindows.filter(w => w.id !== id));
  };

  return (
    <div className="min-h-screen bg-tissue-light">
      <Header />

      <main className="container mx-auto px-4 py-8 max-w-7xl">
        {/* Hero Section */}
        <div className="bg-white rounded-xl shadow-sm border border-tissue-border p-8 mb-8">
          <div className="text-center mb-8">
            <h2 className="text-4xl font-bold text-tissue-dark mb-4">
              Multi-Modal Medical Image Viewer
            </h2>
            <p className="text-lg text-gray-600 max-w-3xl mx-auto">
              A powerful platform for viewing and processing medical images including 2D DICOM,
              PNG/JPG, and 3D NIfTI files with real-time async processing.
            </p>
          </div>

          <div className="flex gap-4 justify-center flex-wrap">
            <button
              onClick={handleCreateDemoJob}
              disabled={isSubmitting}
              className="bg-tissue-primary text-white px-8 py-3 rounded-lg hover:bg-tissue-secondary transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-medium shadow-sm"
            >
              {isSubmitting ? 'Creating Job...' : 'Create Demo Processing Job'}
            </button>
          </div>
        </div>

        {/* File Upload Section */}
        <div className="mb-8">
          <FileUpload onFileUploaded={handleFileUploaded} />
        </div>

        {/* Processing Job Builder */}
        {uploadedFiles.length > 0 && (
          <div className="mb-8">
            <ProcessingJobBuilder
              uploadedFiles={uploadedFiles}
              onJobCreated={handleJobCreated}
            />
          </div>
        )}

        {/* Job Monitor */}
        {activeJobId && (
          <div className="mb-8">
            <JobMonitor jobId={activeJobId} onViewResult={handleViewResult} />
          </div>
        )}

        {/* Image Viewers Grid */}
        {viewerWindows.length > 0 && (
          <div className="mb-8">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-2xl font-bold text-tissue-dark">Image Viewers</h3>
              <span className="text-sm text-gray-500 bg-white px-4 py-2 rounded-lg border border-tissue-border">
                {viewerWindows.length} window{viewerWindows.length !== 1 ? 's' : ''} open
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {viewerWindows.map((window) => (
                <div key={window.id} className="relative group">
                  <button
                    onClick={() => handleRemoveViewer(window.id)}
                    className="absolute top-2 right-2 z-10 bg-red-500 text-white w-8 h-8 rounded-full hover:bg-red-600 transition-colors flex items-center justify-center text-lg font-bold shadow-lg opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    ×
                  </button>
                  <div className="h-96 rounded-lg overflow-hidden shadow-sm border border-tissue-border">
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
          <div className="bg-white rounded-xl shadow-sm border border-tissue-border p-6 hover:shadow-md transition-shadow">
            <div className="text-4xl mb-4">🖼️</div>
            <h3 className="text-xl font-bold text-tissue-dark mb-3">Multi-Format Support</h3>
            <p className="text-gray-600 text-sm leading-relaxed">
              View 2D DICOM (.dcm), standard images (PNG/JPG), and 3D NIfTI (.nii/.nii.gz) files
              in the same interface with seamless multi-window viewing.
            </p>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-tissue-border p-6 hover:shadow-md transition-shadow">
            <div className="text-4xl mb-4">⚡</div>
            <h3 className="text-xl font-bold text-tissue-dark mb-3">Async Processing</h3>
            <p className="text-gray-600 text-sm leading-relaxed">
              Submit batch image processing jobs with Gaussian blur, resize, and segmentation
              operations tracked in real-time with live progress updates.
            </p>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-tissue-border p-6 hover:shadow-md transition-shadow">
            <div className="text-4xl mb-4">🔒</div>
            <h3 className="text-xl font-bold text-tissue-dark mb-3">User Isolation</h3>
            <p className="text-gray-600 text-sm leading-relaxed">
              Each session is isolated with a unique user ID. Your data and processing jobs
              are completely separate from other users for enhanced privacy.
            </p>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-tissue-border mt-12">
        <div className="container mx-auto px-4 py-6">
          <div className="text-center">
            <p className="text-sm text-gray-600">
              © 2025 UPenn Tissue Lab | Radiology Image Viewer System
            </p>
            <p className="text-xs text-gray-500 mt-1">
              Built with Next.js & FastAPI
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
