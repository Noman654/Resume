"""
Image Upload Route

Handles uploading clothing images and triggers the vision ingestion pipeline.
"""

from fastapi import APIRouter, UploadFile, File, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
import os
import uuid
import aiofiles

from app.database import get_db
from app.models.clothing import ClothingItem
from app.services.vision import extract_attributes

router = APIRouter()

UPLOAD_DIR = os.path.join(os.path.dirname(__file__), "..", "..", "uploads")


@router.post("/")
async def upload_image(
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    """
    Upload a clothing image and process it through the vision pipeline.
    
    1. Save the image
    2. Extract attributes via vision model
    3. Enrich with LLM
    4. Store in database
    """
    # Validate file type
    if not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image")
    
    # Generate unique filename
    ext = file.filename.split(".")[-1] if "." in file.filename else "jpg"
    filename = f"{uuid.uuid4().hex[:12]}.{ext}"
    filepath = os.path.join(UPLOAD_DIR, filename)
    
    # Save file
    os.makedirs(UPLOAD_DIR, exist_ok=True)
    async with aiofiles.open(filepath, "wb") as f:
        content = await file.read()
        await f.write(content)
    
    # Extract attributes using vision model
    try:
        attributes = await extract_attributes(filepath)
    except Exception as e:
        # If vision fails, still save with minimal data
        attributes = {
            "category": "unknown",
            "confidence": 0.0
        }
        print(f"Vision extraction failed: {e}")
    
    # Create database entry
    db_item = ClothingItem(
        image_path=f"/uploads/{filename}",
        category=attributes.get("category", "unknown"),
        subtype=attributes.get("subtype"),
        primary_color=attributes.get("primary_color"),
        secondary_color=attributes.get("secondary_color"),
        pattern=attributes.get("pattern"),
        fabric=attributes.get("fabric"),
        sleeve=attributes.get("sleeve"),
        neck=attributes.get("neck"),
        fit=attributes.get("fit"),
        gender_style=attributes.get("gender_style", "unisex"),
        formality=attributes.get("formality"),
        seasons=attributes.get("seasons", []),
        vibes=attributes.get("vibes", []),
        wearable_for=attributes.get("wearable_for", []),
        avoid_for=attributes.get("avoid_for", []),
        pairs_with=attributes.get("pairs_with", []),
        confidence=attributes.get("confidence", 0.5),
        is_verified=False
    )
    
    db.add(db_item)
    db.commit()
    db.refresh(db_item)
    
    return {
        "message": "Image uploaded and processed",
        "item": db_item.to_dict(),
        "requires_verification": not db_item.is_verified
    }


@router.post("/batch")
async def upload_batch(
    files: List[UploadFile] = File(...),
    db: Session = Depends(get_db)
):
    """Upload multiple images at once."""
    results = []
    for file in files:
        try:
            result = await upload_image(file=file, db=db)
            results.append({"filename": file.filename, "status": "success", **result})
        except Exception as e:
            results.append({"filename": file.filename, "status": "error", "error": str(e)})
    
    return {
        "processed": len(results),
        "results": results
    }
