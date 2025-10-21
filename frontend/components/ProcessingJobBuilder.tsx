'use client';

import { useState } from 'react';
import { api, JobCreate } from '@/lib/api';

interface UploadedFile {
  filePath: string;
  fileName: string;
  fileType: 'png' | 'jpg' | 'dicom' | 'nifti';
}

interface ProcessingJobBuilderProps {
  uploadedFiles: UploadedFile[];
  onJobCreated: (jobId: string) => void;
}

export default function ProcessingJobBuilder({ uploadedFiles, onJobCreated }: ProcessingJobBuilderProps) {
  const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());
  const [processingType, setProcessingType] = useState<'gaussian_blur' | 'resize' | 'fake_mask' | 'totalsegmentator'>('gaussian_blur');
  const [parameters, setParameters] = useState<Record<string, any>>({ sigma: 2.0 });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleFileToggle = (filePath: string) => {
    const newSelected = new Set(selectedFiles);
    if (newSelected.has(filePath)) {
      newSelected.delete(filePath);
    } else {
      newSelected.add(filePath);
    }
    setSelectedFiles(newSelected);
  };

  const handleProcessingTypeChange = (type: 'gaussian_blur' | 'resize' | 'fake_mask' | 'totalsegmentator') => {
    setProcessingType(type);

    // Set default parameters based on type
    switch (type) {
      case 'gaussian_blur':
        setParameters({ sigma: 2.0 });
        break;
      case 'resize':
        setParameters({ width: 256, height: 256 });
        break;
      case 'fake_mask':
        setParameters({});
        break;
      case 'totalsegmentator':
        setParameters({ use_mock: true, task: 'total', fast: true, device: 'cpu' });
        break;
    }
  };

  const handleSubmit = async () => {
    if (selectedFiles.size === 0) {
      alert('Please select at least one file');
      return;
    }

    setIsSubmitting(true);

    try {
      const jobCreate: JobCreate = {
        tasks: Array.from(selectedFiles).map(filePath => ({
          image_path: filePath,
          processing_type: processingType,
          parameters: parameters,
        })),
      };

      const job = await api.createJob(jobCreate);
      onJobCreated(job.job_id);

      // Reset selection
      setSelectedFiles(new Set());
    } catch (error) {
      console.error('Failed to create job:', error);
      alert('Failed to create processing job. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (uploadedFiles.length === 0) {
    return null;
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-tissue-border p-6">
      <h3 className="text-xl font-bold text-tissue-dark mb-4">Create Processing Job</h3>

      {/* File Selection */}
      <div className="mb-6">
        <label className="block text-sm font-semibold text-tissue-dark mb-3">
          Select Files to Process ({selectedFiles.size} selected)
        </label>
        <div className="max-h-48 overflow-y-auto border border-tissue-border rounded-lg p-3 space-y-2">
          {uploadedFiles.map(file => (
            <label
              key={file.filePath}
              className="flex items-center gap-3 p-2 hover:bg-tissue-light rounded cursor-pointer transition-colors"
            >
              <input
                type="checkbox"
                checked={selectedFiles.has(file.filePath)}
                onChange={() => handleFileToggle(file.filePath)}
                className="w-4 h-4 text-tissue-primary border-gray-300 rounded focus:ring-tissue-primary"
              />
              <span className="text-sm text-tissue-dark truncate flex-1">{file.fileName}</span>
              <span className="text-xs bg-tissue-light px-2 py-1 rounded text-tissue-primary font-medium">
                {file.fileType.toUpperCase()}
              </span>
            </label>
          ))}
        </div>
      </div>

      {/* Processing Type Selection */}
      <div className="mb-6">
        <label className="block text-sm font-semibold text-tissue-dark mb-3">
          Processing Type
        </label>
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => handleProcessingTypeChange('gaussian_blur')}
            className={`px-4 py-3 rounded-lg border-2 transition-all ${
              processingType === 'gaussian_blur'
                ? 'border-tissue-primary bg-tissue-primary text-white'
                : 'border-tissue-border hover:border-tissue-primary'
            }`}
          >
            <div className="font-semibold text-sm">Gaussian Blur</div>
          </button>
          <button
            onClick={() => handleProcessingTypeChange('resize')}
            className={`px-4 py-3 rounded-lg border-2 transition-all ${
              processingType === 'resize'
                ? 'border-tissue-primary bg-tissue-primary text-white'
                : 'border-tissue-border hover:border-tissue-primary'
            }`}
          >
            <div className="font-semibold text-sm">Resize</div>
          </button>
          <button
            onClick={() => handleProcessingTypeChange('fake_mask')}
            className={`px-4 py-3 rounded-lg border-2 transition-all ${
              processingType === 'fake_mask'
                ? 'border-tissue-primary bg-tissue-primary text-white'
                : 'border-tissue-border hover:border-tissue-primary'
            }`}
          >
            <div className="font-semibold text-sm">Fake Mask</div>
          </button>
          <button
            onClick={() => handleProcessingTypeChange('totalsegmentator')}
            className={`px-4 py-3 rounded-lg border-2 transition-all ${
              processingType === 'totalsegmentator'
                ? 'border-tissue-primary bg-tissue-primary text-white'
                : 'border-tissue-border hover:border-tissue-primary'
            }`}
          >
            <div className="font-semibold text-sm">TotalSegmentator</div>
            <div className="text-xs mt-1 opacity-80">Medical Image Segmentation</div>
          </button>
        </div>
      </div>

      {/* Parameters */}
      <div className="mb-6">
        <label className="block text-sm font-semibold text-tissue-dark mb-3">
          Parameters
        </label>
        {processingType === 'gaussian_blur' && (
          <div>
            <label className="block text-xs text-gray-600 mb-1">Sigma</label>
            <input
              type="number"
              value={parameters.sigma || 2.0}
              onChange={(e) => setParameters({ sigma: parseFloat(e.target.value) })}
              className="w-full px-3 py-2 border border-tissue-border rounded-lg focus:outline-none focus:ring-2 focus:ring-tissue-primary"
              step="0.1"
              min="0.1"
            />
          </div>
        )}
        {processingType === 'resize' && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-gray-600 mb-1">Width</label>
              <input
                type="number"
                value={parameters.width || 256}
                onChange={(e) => setParameters({ ...parameters, width: parseInt(e.target.value) })}
                className="w-full px-3 py-2 border border-tissue-border rounded-lg focus:outline-none focus:ring-2 focus:ring-tissue-primary"
                min="1"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-600 mb-1">Height</label>
              <input
                type="number"
                value={parameters.height || 256}
                onChange={(e) => setParameters({ ...parameters, height: parseInt(e.target.value) })}
                className="w-full px-3 py-2 border border-tissue-border rounded-lg focus:outline-none focus:ring-2 focus:ring-tissue-primary"
                min="1"
              />
            </div>
          </div>
        )}
        {processingType === 'fake_mask' && (
          <p className="text-sm text-gray-500">No parameters required for fake mask generation.</p>
        )}
        {processingType === 'totalsegmentator' && (
          <div className="space-y-3">
            <div>
              <label className="flex items-center gap-2 text-xs text-gray-600 mb-1">
                <input
                  type="checkbox"
                  checked={parameters.use_mock || true}
                  onChange={(e) => setParameters({ ...parameters, use_mock: e.target.checked })}
                  className="w-4 h-4 text-tissue-primary border-gray-300 rounded focus:ring-tissue-primary"
                />
                Use Mock Mode (Fast Demo - No GPU Required)
              </label>
            </div>
            {!parameters.use_mock && (
              <>
                <div>
                  <label className="block text-xs text-gray-600 mb-1">Segmentation Task</label>
                  <select
                    value={parameters.task || 'total'}
                    onChange={(e) => setParameters({ ...parameters, task: e.target.value })}
                    className="w-full px-3 py-2 border border-tissue-border rounded-lg focus:outline-none focus:ring-2 focus:ring-tissue-primary"
                  >
                    <option value="total">Total (Full Body)</option>
                    <option value="lung_vessels">Lung Vessels</option>
                    <option value="body">Body</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-gray-600 mb-1">Device</label>
                  <select
                    value={parameters.device || 'cpu'}
                    onChange={(e) => setParameters({ ...parameters, device: e.target.value })}
                    className="w-full px-3 py-2 border border-tissue-border rounded-lg focus:outline-none focus:ring-2 focus:ring-tissue-primary"
                  >
                    <option value="cpu">CPU (Slower)</option>
                    <option value="cuda">GPU (Requires CUDA)</option>
                  </select>
                </div>
                <div>
                  <label className="flex items-center gap-2 text-xs text-gray-600 mb-1">
                    <input
                      type="checkbox"
                      checked={parameters.fast !== false}
                      onChange={(e) => setParameters({ ...parameters, fast: e.target.checked })}
                      className="w-4 h-4 text-tissue-primary border-gray-300 rounded focus:ring-tissue-primary"
                    />
                    Fast Mode (Lower Quality, Faster Processing)
                  </label>
                </div>
              </>
            )}
            <p className="text-xs text-gray-500 italic">
              Note: Real TotalSegmentator requires ~500MB model download and significant compute resources.
              Mock mode recommended for demo purposes.
            </p>
          </div>
        )}
      </div>

      {/* Submit Button */}
      <button
        onClick={handleSubmit}
        disabled={isSubmitting || selectedFiles.size === 0}
        className="w-full bg-tissue-primary text-white px-6 py-3 rounded-lg hover:bg-tissue-secondary transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-semibold shadow-sm"
      >
        {isSubmitting ? 'Creating Job...' : `Process ${selectedFiles.size} File${selectedFiles.size !== 1 ? 's' : ''}`}
      </button>
    </div>
  );
}
