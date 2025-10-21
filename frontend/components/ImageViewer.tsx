'use client';

import { useEffect, useRef, useState } from 'react';

interface ImageViewerProps {
  imageUrl: string;
  imageType: 'png' | 'jpg' | 'dicom' | 'nifti';
  title?: string;
  segmentationUrl?: string;  // Optional segmentation mask overlay
}

export default function ImageViewer({ imageUrl, imageType, title, segmentationUrl }: ImageViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const niivueInstanceRef = useRef<any>(null);
  const [segmentationOpacity, setSegmentationOpacity] = useState(0.5);

  useEffect(() => {
    const waitForElement = async <T extends HTMLElement>(
      resolver: () => T | null,
      maxAttempts = 10
    ): Promise<T> => {
      let attempt = 0;
      let element = resolver();
      while (!element && attempt < maxAttempts) {
        await new Promise(requestAnimationFrame);
        element = resolver();
        attempt += 1;
      }
      if (!element) {
        throw new Error('Container element not available');
      }
      return element;
    };

    const loadImage = async () => {
      try {
        setLoading(true);
        setError(null);

        if (imageType === 'png' || imageType === 'jpg') {
          // Simple image display
          await loadStandardImage();
        } else if (imageType === 'dicom') {
          // DICOM viewer using cornerstone
          await loadDICOMViewer();
        } else if (imageType === 'nifti') {
          // NIfTI viewer using Niivue
          await loadNIfTIViewer();
        }
      } catch (err) {
        console.error('Image loading error:', err);
        setError(err instanceof Error ? err.message : 'Unknown error');
        setLoading(false);
      }
    };

    const loadStandardImage = async () => {
      const container = await waitForElement(() => containerRef.current);

      const img = document.createElement('img');
      img.src = imageUrl;
      img.className = 'max-w-full max-h-full object-contain';
      img.onload = () => setLoading(false);
      img.onerror = () => {
        setError('Failed to load image');
        setLoading(false);
      };

      container.innerHTML = '';
      container.appendChild(img);
    };

    const loadDICOMViewer = async () => {
      const container = await waitForElement(() => containerRef.current);

      try {
        // Dynamic import to avoid SSR issues
        const cornerstone = await import('cornerstone-core');
        const cornerstoneWADOImageLoader = await import('cornerstone-wado-image-loader');
        const dicomParser = await import('dicom-parser');

        // Configure WADO Image Loader
        cornerstoneWADOImageLoader.external.cornerstone = cornerstone;
        cornerstoneWADOImageLoader.external.dicomParser = dicomParser;

        // Create a dedicated div for cornerstone
        const dicomElement = document.createElement('div');
        dicomElement.style.width = '100%';
        dicomElement.style.height = '100%';
        dicomElement.style.minHeight = '400px';

        container.innerHTML = '';
        container.appendChild(dicomElement);

        // Enable the element for cornerstone
        cornerstone.enable(dicomElement);

        // Load and display the image
        const imageId = `wadouri:${imageUrl}`;
        const image = await cornerstone.loadImage(imageId);
        cornerstone.displayImage(dicomElement, image);

        setLoading(false);
      } catch (err) {
        console.error('DICOM loading error:', err);
        setError(`Failed to load DICOM image: ${err instanceof Error ? err.message : 'Unknown error'}`);
        setLoading(false);
      }
    };

    const loadNIfTIViewer = async () => {
      const canvas = await waitForElement(() => canvasRef.current);

      try {
        // Dynamic import to avoid SSR issues
        const { Niivue } = await import('@niivue/niivue');

        // Clean up previous instance
        if (niivueInstanceRef.current) {
          try {
            niivueInstanceRef.current.removeAllVolumes?.();
          } catch {
            // ignore cleanup errors
          }
          niivueInstanceRef.current = null;
        }

        // Create Niivue instance
        const nv = new Niivue({
          textHeight: 0.05,
          colorbarHeight: 0.05,
        });

        niivueInstanceRef.current = nv;

        // Attach to canvas
        await nv.attachToCanvas(canvas);

        // Load volumes (base image + optional segmentation)
        const volumes = [{ url: imageUrl }];

        if (segmentationUrl) {
          // Add segmentation as overlay with colormap
          volumes.push({
            url: segmentationUrl,
            colormap: 'actc',  // Anatomical colormap
            opacity: segmentationOpacity,
          });
        }

        await nv.loadVolumes(volumes);

        setLoading(false);
      } catch (err) {
        console.error('NIfTI loading error:', err);
        setError(`Failed to load NIfTI image: ${err instanceof Error ? err.message : 'Unknown error'}`);
        setLoading(false);
      }
    };

    loadImage();

    // Cleanup
    return () => {
      if (imageType === 'dicom' && containerRef.current) {
        import('cornerstone-core').then(cornerstone => {
          try {
            const dicomElement = containerRef.current?.querySelector('div');
            if (dicomElement) {
              cornerstone.disable(dicomElement as HTMLDivElement);
            }
          } catch (e) {
            // Element might not be enabled
          }
        });
      }
      if (niivueInstanceRef.current) {
        try {
          niivueInstanceRef.current.removeAllVolumes?.();
        } catch {
          // ignore cleanup issues
        }
        niivueInstanceRef.current = null;
      }
    };
  }, [imageUrl, imageType, segmentationUrl, segmentationOpacity]);

  // Handle segmentation opacity change
  const handleOpacityChange = (newOpacity: number) => {
    setSegmentationOpacity(newOpacity);
    if (niivueInstanceRef.current && segmentationUrl) {
      // Update opacity in Niivue if viewer is active
      niivueInstanceRef.current.setOpacity(1, newOpacity);
    }
  };

  return (
    <div className="bg-white rounded-lg overflow-hidden h-full flex flex-col border border-tissue-border">
      {title && (
        <div className="bg-tissue-primary text-white px-4 py-2 text-sm font-semibold">
          {title}
        </div>
      )}
      {segmentationUrl && imageType === 'nifti' && (
        <div className="bg-tissue-light border-b border-tissue-border px-4 py-2">
          <label className="flex items-center gap-3 text-xs text-tissue-dark">
            <span className="font-semibold">Segmentation Opacity:</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.1"
              value={segmentationOpacity}
              onChange={(e) => handleOpacityChange(parseFloat(e.target.value))}
              className="flex-1"
            />
            <span className="font-mono">{(segmentationOpacity * 100).toFixed(0)}%</span>
          </label>
        </div>
      )}
      <div className="flex-1 relative bg-tissue-light">
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center z-10">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-tissue-primary"></div>
          </div>
        )}
        {error && (
          <div className="absolute inset-0 flex items-center justify-center p-4 z-10">
            <div className="bg-red-50 text-red-700 px-4 py-3 rounded-lg max-w-md border border-red-200">
              <p className="font-semibold mb-1">Error Loading Image</p>
              <p className="text-sm">{error}</p>
            </div>
          </div>
        )}
        {imageType === 'nifti' ? (
          <canvas
            ref={canvasRef}
            className="w-full h-full"
            style={{ minHeight: '400px' }}
          />
        ) : (
          <div
            ref={containerRef}
            className="w-full h-full flex items-center justify-center p-4"
            style={{ minHeight: '400px' }}
          />
        )}
      </div>
    </div>
  );
}
