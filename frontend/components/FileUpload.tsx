'use client';

import { useState, useCallback } from 'react';
import { api } from '@/lib/api';

interface FileUploadProps {
  onFileUploaded: (fileUrl: string, fileType: 'png' | 'jpg' | 'dicom' | 'nifti', fileName: string, filePath: string) => void;
}

export default function FileUpload({ onFileUploaded }: FileUploadProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string>('');

  const detectFileType = (fileName: string): 'png' | 'jpg' | 'dicom' | 'nifti' => {
    const lower = fileName.toLowerCase();
    if (lower.endsWith('.dcm')) return 'dicom';
    if (lower.endsWith('.nii') || lower.endsWith('.nii.gz')) return 'nifti';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'jpg';
    return 'png';
  };

  const handleFileUpload = async (file: File) => {
    setIsUploading(true);
    setUploadProgress(`Uploading ${file.name}...`);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await api.uploadFile(formData);

      const fileType = detectFileType(file.name);
      onFileUploaded(response.file_url, fileType, file.name, response.file_path);

      setUploadProgress(`✓ ${file.name} uploaded successfully`);
      setTimeout(() => setUploadProgress(''), 2000);
    } catch (error) {
      console.error('Upload failed:', error);
      setUploadProgress(`✗ Failed to upload ${file.name}`);
      setTimeout(() => setUploadProgress(''), 3000);
    } finally {
      setIsUploading(false);
    }
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    const files = Array.from(e.dataTransfer.files);
    files.forEach(file => handleFileUpload(file));
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files) {
      Array.from(files).forEach(file => handleFileUpload(file));
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-tissue-border p-6">
      <h3 className="text-xl font-bold text-tissue-dark mb-4">Upload Medical Images</h3>

      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        className={`
          border-2 border-dashed rounded-lg p-8 text-center transition-all
          ${isDragging
            ? 'border-tissue-primary bg-tissue-primary bg-opacity-5'
            : 'border-tissue-border hover:border-tissue-primary hover:bg-tissue-light'
          }
          ${isUploading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
        `}
      >
        <div className="text-4xl mb-3">📁</div>
        <p className="text-tissue-dark font-medium mb-2">
          Drag and drop files here
        </p>
        <p className="text-sm text-gray-500 mb-4">
          or click to browse
        </p>

        <input
          type="file"
          multiple
          accept=".dcm,.nii,.nii.gz,.png,.jpg,.jpeg"
          onChange={handleFileInput}
          disabled={isUploading}
          className="hidden"
          id="file-upload"
        />
        <label
          htmlFor="file-upload"
          className="inline-block bg-tissue-primary text-white px-6 py-2 rounded-lg hover:bg-tissue-secondary transition-colors cursor-pointer disabled:opacity-50"
        >
          Select Files
        </label>

        <p className="text-xs text-gray-500 mt-4">
          Supported: DICOM (.dcm), NIfTI (.nii, .nii.gz), PNG, JPG
        </p>
      </div>

      {uploadProgress && (
        <div className={`mt-4 p-3 rounded-lg text-sm ${
          uploadProgress.startsWith('✓')
            ? 'bg-green-50 text-green-700 border border-green-200'
            : uploadProgress.startsWith('✗')
            ? 'bg-red-50 text-red-700 border border-red-200'
            : 'bg-blue-50 text-blue-700 border border-blue-200'
        }`}>
          {uploadProgress}
        </div>
      )}
    </div>
  );
}
