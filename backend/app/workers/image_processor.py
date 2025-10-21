import asyncio
import os
from typing import Dict, Any
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
import cv2
import pydicom
import nibabel as nib
from pathlib import Path
from app.models.job import ProcessingType, TaskStatus
from app.services.storage import storage
from app.monitoring.metrics import metrics
from app.workers.segmentation import segmentation_processor


class ImageProcessor:
    """
    CPU-intensive image processing operations with concurrency control and observability.
    Uses asyncio.Semaphore for rate limiting and Prometheus metrics for monitoring.
    """

    def __init__(self, output_dir: str = "processed_images", max_concurrent_tasks: int = 5):
        self.output_dir = output_dir
        os.makedirs(output_dir, exist_ok=True)

        # Concurrency control - limit number of concurrent tasks
        self.semaphore = asyncio.Semaphore(max_concurrent_tasks)
        self.max_concurrent_tasks = max_concurrent_tasks

    async def process_task(self, user_id: str, task_id: str):
        """Process a single task asynchronously with rate limiting and metrics"""
        task = await storage.get_task(user_id, task_id)
        if not task:
            return

        # Acquire semaphore for rate limiting
        async with self.semaphore:
            try:
                # Record task start
                metrics.task_started(user_id, task_id)

                # Update status to RUNNING
                await storage.update_task_status(user_id, task_id, TaskStatus.RUNNING)

                # Simulate CPU-intensive work
                await asyncio.sleep(0.5)  # Simulate processing time

                # Process based on type
                result_path = await self._process_image(
                    task.image_path,
                    task.processing_type,
                    task.parameters,
                    user_id,
                    task_id
                )

                # Update status to SUCCEEDED
                await storage.update_task_status(
                    user_id,
                    task_id,
                    TaskStatus.SUCCEEDED,
                    result_path=result_path
                )

                # Record task completion
                metrics.task_completed(
                    user_id,
                    task_id,
                    task.processing_type.value,
                    'succeeded'
                )

            except Exception as e:
                # Update status to FAILED
                await storage.update_task_status(
                    user_id,
                    task_id,
                    TaskStatus.FAILED,
                    error_message=str(e)
                )

                # Record task failure
                metrics.task_completed(
                    user_id,
                    task_id,
                    task.processing_type.value if task.processing_type else 'unknown',
                    'failed'
                )

    async def _process_image(
        self,
        image_path: str,
        processing_type: ProcessingType,
        parameters: Dict[str, Any],
        user_id: str,
        task_id: str
    ) -> str:
        """Process image based on processing type"""

        # Create user-specific output directory
        user_output_dir = os.path.join(self.output_dir, user_id)
        os.makedirs(user_output_dir, exist_ok=True)

        # Handle TotalSegmentator separately (outputs NIfTI, not PNG)
        if processing_type == ProcessingType.TOTALSEGMENTATOR:
            output_dir = os.path.join(user_output_dir, f"{task_id}_segmentation")
            os.makedirs(output_dir, exist_ok=True)

            # Run segmentation in thread pool
            loop = asyncio.get_event_loop()
            result = await loop.run_in_executor(
                None,
                self._process_segmentation,
                image_path,
                output_dir,
                parameters
            )

            # Return the combined segmentation file path
            return result.get('combined_file', output_dir)

        # Standard processing types
        output_filename = f"{task_id}_{processing_type.value}.png"
        output_path = os.path.join(user_output_dir, output_filename)

        # Run CPU-intensive operation in thread pool
        loop = asyncio.get_event_loop()
        await loop.run_in_executor(
            None,
            self._process_sync,
            image_path,
            processing_type,
            parameters,
            output_path
        )

        return output_path

    def _load_image(self, image_path: str) -> np.ndarray:
        """Load image based on file type"""
        if not os.path.exists(image_path):
            # For demo purposes, create a sample image if path doesn't exist
            return np.random.randint(0, 255, (256, 256, 3), dtype=np.uint8)

        file_ext = ''.join(Path(image_path).suffixes).lower()

        if file_ext.endswith('.dcm'):
            # Load DICOM file
            dcm = pydicom.dcmread(image_path)
            img = dcm.pixel_array

            # Normalize to 8-bit
            img = ((img - img.min()) / (img.max() - img.min()) * 255).astype(np.uint8)

            # Convert grayscale to RGB if needed
            if img.ndim == 2:
                img = np.stack([img, img, img], axis=2)

            return img

        elif file_ext.endswith('.nii') or file_ext.endswith('.nii.gz'):
            # Load NIfTI file
            nii = nib.load(image_path)
            data = nii.get_fdata()

            # Take middle slice for 3D volumes
            if data.ndim == 3:
                mid_slice = data.shape[2] // 2
                img = data[:, :, mid_slice]
            else:
                img = data

            # Normalize to 8-bit
            img = ((img - img.min()) / (img.max() - img.min()) * 255).astype(np.uint8)

            # Convert grayscale to RGB if needed
            if img.ndim == 2:
                img = np.stack([img, img, img], axis=2)

            return img

        else:
            # Standard image formats (PNG, JPG)
            return np.array(Image.open(image_path))

    def _process_sync(
        self,
        image_path: str,
        processing_type: ProcessingType,
        parameters: Dict[str, Any],
        output_path: str
    ):
        """Synchronous image processing operations"""

        # Load image based on file type
        img = self._load_image(image_path)

        if processing_type == ProcessingType.GAUSSIAN_BLUR:
            sigma = parameters.get("sigma", 2.0)
            if img.ndim == 3:
                result = np.stack([
                    gaussian_filter(img[:, :, i], sigma=sigma)
                    for i in range(img.shape[2])
                ], axis=2)
            else:
                result = gaussian_filter(img, sigma=sigma)

        elif processing_type == ProcessingType.RESIZE:
            width = parameters.get("width", 128)
            height = parameters.get("height", 128)
            result = cv2.resize(img, (width, height))

        elif processing_type == ProcessingType.FAKE_MASK:
            # Generate a fake segmentation mask
            if img.ndim == 3:
                gray = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY)
            else:
                gray = img

            # Simple thresholding to create mask
            _, mask = cv2.threshold(gray, 127, 255, cv2.THRESH_BINARY)

            # Apply some morphological operations
            kernel = np.ones((5, 5), np.uint8)
            mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)
            mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)

            # Convert to RGB for visualization
            result = cv2.cvtColor(mask, cv2.COLOR_GRAY2RGB)

        else:
            result = img

        # Save result
        result_img = Image.fromarray(result.astype(np.uint8))
        result_img.save(output_path)

    def _process_segmentation(
        self,
        image_path: str,
        output_dir: str,
        parameters: Dict[str, Any]
    ) -> Dict[str, Any]:
        """
        Process image using TotalSegmentator

        Args:
            image_path: Path to input NIfTI file
            output_dir: Directory for segmentation results
            parameters: Processing parameters (task, fast, use_mock, device)

        Returns:
            Dictionary with segmentation results
        """
        # Get parameters
        use_mock = parameters.get('use_mock', True)  # Default to mock for demo
        task = parameters.get('task', 'total')
        fast = parameters.get('fast', True)
        device = parameters.get('device', 'cpu')

        try:
            if use_mock:
                # Use mock segmentation for demo/testing
                result = segmentation_processor.segment_mock(
                    image_path,
                    output_dir,
                    task=task
                )
            else:
                # Use real TotalSegmentator
                result = segmentation_processor.segment(
                    image_path,
                    output_dir,
                    task=task,
                    fast=fast,
                    device=device,
                    verbose=False
                )

            # Create combined segmentation file if not already present
            combined_file = os.path.join(output_dir, 'segmentation.nii.gz')
            if not os.path.exists(combined_file) and result.get('output_files'):
                # Merge individual masks if needed
                segmentation_processor.merge_segmentations(
                    output_dir,
                    combined_file
                )

            result['combined_file'] = combined_file
            return result

        except Exception as e:
            raise RuntimeError(f"Segmentation processing failed: {str(e)}")


# Global processor instance
processor = ImageProcessor()
