from fastapi import APIRouter, File, UploadFile, Header, HTTPException
from pathlib import Path
import shutil
import uuid
from typing import Optional

router = APIRouter()

# Base directory for uploaded files
UPLOAD_DIR = Path("uploads")
UPLOAD_DIR.mkdir(exist_ok=True)


@router.post("/upload")
async def upload_file(
    file: UploadFile = File(...),
    x_user_id: str = Header(..., alias="X-User-ID")
):
    """
    Upload a medical image file (DICOM, NIfTI, PNG, JPG).
    Returns the file path and accessible URL.
    """
    # Validate file type
    allowed_extensions = ['.dcm', '.nii', '.nii.gz', '.png', '.jpg', '.jpeg']
    file_ext = ''.join(Path(file.filename).suffixes).lower()

    if not any(file_ext.endswith(ext) for ext in allowed_extensions):
        raise HTTPException(
            status_code=400,
            detail=f"Invalid file type. Allowed: {', '.join(allowed_extensions)}"
        )

    # Create user-specific directory
    user_dir = UPLOAD_DIR / x_user_id
    user_dir.mkdir(exist_ok=True)

    # Generate unique filename
    unique_id = str(uuid.uuid4())[:8]
    safe_filename = f"{unique_id}_{Path(file.filename).name}"
    file_path = user_dir / safe_filename

    # Save file
    try:
        with file_path.open("wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to save file: {str(e)}")

    # Return file information
    return {
        "file_path": str(file_path),
        "file_url": f"/uploads/{x_user_id}/{safe_filename}",
        "filename": file.filename,
        "size": file_path.stat().st_size
    }
