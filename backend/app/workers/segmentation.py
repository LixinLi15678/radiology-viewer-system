"""
TotalSegmentator Integration Module
Provides medical image segmentation using TotalSegmentator
"""

import os
import shutil
import subprocess
from pathlib import Path
from typing import Dict, Any, Optional
import nibabel as nib
import numpy as np


class SegmentationProcessor:
    """
    Wrapper for TotalSegmentator medical image segmentation.
    Handles both GPU and CPU execution with model caching.
    """

    def __init__(self, cache_dir: str = "models_cache"):
        """
        Initialize segmentation processor

        Args:
            cache_dir: Directory to cache TotalSegmentator models
        """
        self.cache_dir = Path(cache_dir)
        self.cache_dir.mkdir(parents=True, exist_ok=True)

        # Set environment variables for model caching
        os.environ['TOTALSEG_WEIGHTS_PATH'] = str(self.cache_dir)

        self._check_installation()

    def _check_installation(self) -> bool:
        """
        Check if TotalSegmentator is properly installed

        Returns:
            True if installed and working, False otherwise
        """
        try:
            result = subprocess.run(
                ['TotalSegmentator', '--help'],
                capture_output=True,
                timeout=10
            )
            return result.returncode == 0
        except (subprocess.TimeoutExpired, FileNotFoundError):
            return False

    def segment(
        self,
        input_path: str,
        output_dir: str,
        task: str = "total",
        fast: bool = True,
        device: str = "cpu",
        verbose: bool = False
    ) -> Dict[str, Any]:
        """
        Run TotalSegmentator on medical image

        Args:
            input_path: Path to input NIfTI file
            output_dir: Directory to save segmentation results
            task: Segmentation task ('total', 'lung_vessels', 'body', etc.)
            fast: Use faster model (lower quality but faster)
            device: 'cpu' or 'cuda'
            verbose: Print detailed output

        Returns:
            Dictionary with segmentation results and metadata
        """
        # Validate input
        if not os.path.exists(input_path):
            raise FileNotFoundError(f"Input file not found: {input_path}")

        # Create output directory
        output_path = Path(output_dir)
        output_path.mkdir(parents=True, exist_ok=True)

        # Build command
        cmd = [
            'TotalSegmentator',
            '-i', input_path,
            '-o', str(output_path),
            '--task', task,
            '--device', device
        ]

        if fast:
            cmd.append('--fast')

        if verbose:
            cmd.append('--verbose')

        try:
            # Run segmentation
            result = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=600  # 10 minute timeout
            )

            if result.returncode != 0:
                raise RuntimeError(f"TotalSegmentator failed: {result.stderr}")

            # Collect output files
            output_files = list(output_path.glob('*.nii.gz'))

            return {
                'success': True,
                'output_dir': str(output_path),
                'output_files': [str(f) for f in output_files],
                'num_structures': len(output_files),
                'task': task,
                'device': device,
                'fast_mode': fast
            }

        except subprocess.TimeoutExpired:
            raise RuntimeError("Segmentation timed out (>10 minutes)")
        except Exception as e:
            raise RuntimeError(f"Segmentation failed: {str(e)}")

    def segment_mock(
        self,
        input_path: str,
        output_dir: str,
        task: str = "total"
    ) -> Dict[str, Any]:
        """
        Create mock segmentation for demo/testing purposes
        Much faster than actual TotalSegmentator

        Args:
            input_path: Path to input NIfTI file
            output_dir: Directory to save mock segmentation
            task: Segmentation task (for labeling only)

        Returns:
            Dictionary with mock segmentation results
        """
        # Load input image
        nii = nib.load(input_path)
        data = nii.get_fdata()

        # Create output directory
        output_path = Path(output_dir)
        output_path.mkdir(parents=True, exist_ok=True)

        # Create simple mock segmentation masks
        # Simulate common anatomical structures
        mock_structures = {
            'liver': self._create_mock_organ(data, center_ratio=(0.6, 0.5, 0.5), size_ratio=0.15),
            'kidney_left': self._create_mock_organ(data, center_ratio=(0.4, 0.4, 0.5), size_ratio=0.08),
            'kidney_right': self._create_mock_organ(data, center_ratio=(0.4, 0.6, 0.5), size_ratio=0.08),
            'spleen': self._create_mock_organ(data, center_ratio=(0.5, 0.3, 0.5), size_ratio=0.10),
        }

        # Save each structure as NIfTI
        output_files = []
        for name, mask in mock_structures.items():
            output_file = output_path / f"{name}.nii.gz"
            mask_nii = nib.Nifti1Image(mask.astype(np.uint8), nii.affine, nii.header)
            nib.save(mask_nii, output_file)
            output_files.append(str(output_file))

        # Create combined segmentation
        combined = np.zeros_like(data, dtype=np.uint8)
        for idx, (name, mask) in enumerate(mock_structures.items(), 1):
            combined[mask > 0] = idx

        combined_file = output_path / 'segmentation.nii.gz'
        combined_nii = nib.Nifti1Image(combined, nii.affine, nii.header)
        nib.save(combined_nii, combined_file)
        output_files.append(str(combined_file))

        return {
            'success': True,
            'output_dir': str(output_path),
            'output_files': output_files,
            'num_structures': len(mock_structures),
            'task': task,
            'device': 'mock',
            'fast_mode': True,
            'mock': True
        }

    def _create_mock_organ(
        self,
        image_data: np.ndarray,
        center_ratio: tuple = (0.5, 0.5, 0.5),
        size_ratio: float = 0.1
    ) -> np.ndarray:
        """
        Create a mock organ segmentation mask

        Args:
            image_data: Original image data for shape reference
            center_ratio: Relative position of organ center (x, y, z)
            size_ratio: Relative size of organ

        Returns:
            Binary mask for the organ
        """
        shape = image_data.shape
        mask = np.zeros(shape, dtype=np.uint8)

        # Calculate center and radius
        center = tuple(int(s * r) for s, r in zip(shape, center_ratio))
        radius = tuple(int(s * size_ratio) for s in shape)

        # Create ellipsoid mask
        for i in range(shape[0]):
            for j in range(shape[1]):
                for k in range(shape[2]):
                    dist = sum(
                        ((i - center[0]) / radius[0]) ** 2,
                        ((j - center[1]) / radius[1]) ** 2,
                        ((k - center[2]) / radius[2]) ** 2
                    )
                    if dist <= 1.0:
                        mask[i, j, k] = 1

        return mask

    def merge_segmentations(
        self,
        segmentation_dir: str,
        output_file: str,
        colormap: Optional[Dict[str, int]] = None
    ) -> str:
        """
        Merge individual segmentation masks into single labeled volume

        Args:
            segmentation_dir: Directory containing individual masks
            output_file: Path for merged output
            colormap: Optional mapping of structure names to label IDs

        Returns:
            Path to merged segmentation file
        """
        seg_path = Path(segmentation_dir)
        mask_files = sorted(seg_path.glob('*.nii.gz'))

        if not mask_files:
            raise ValueError(f"No segmentation files found in {segmentation_dir}")

        # Load first mask to get dimensions
        first_nii = nib.load(mask_files[0])
        merged = np.zeros(first_nii.shape, dtype=np.uint8)

        # Merge all masks with unique labels
        for idx, mask_file in enumerate(mask_files, 1):
            if mask_file.name == 'segmentation.nii.gz':
                continue  # Skip if already merged

            mask_nii = nib.load(mask_file)
            mask_data = mask_nii.get_fdata()

            # Assign unique label
            label = colormap.get(mask_file.stem, idx) if colormap else idx
            merged[mask_data > 0] = label

        # Save merged segmentation
        merged_nii = nib.Nifti1Image(merged, first_nii.affine, first_nii.header)
        nib.save(merged_nii, output_file)

        return output_file


# Global instance
segmentation_processor = SegmentationProcessor()
