"""
Clothing Items CRUD API Routes
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import or_
from typing import Optional, List

from app.database import get_db
from app.models.clothing import ClothingItem, CATEGORIES, PATTERNS, VIBES, SEASONS
from pydantic import BaseModel


router = APIRouter()


# === Pydantic Schemas ===

class ClothingItemCreate(BaseModel):
    """Schema for creating a new clothing item."""
    image_path: str
    category: str
    subtype: Optional[str] = None
    primary_color: Optional[str] = None
    secondary_color: Optional[str] = None
    pattern: Optional[str] = None
    fabric: Optional[str] = None
    sleeve: Optional[str] = None
    neck: Optional[str] = None
    fit: Optional[str] = None
    gender_style: str = "unisex"
    formality: Optional[float] = None
    seasons: List[str] = []
    vibes: List[str] = []
    wearable_for: List[str] = []
    avoid_for: List[str] = []
    pairs_with: List[str] = []
    confidence: float = 0.5


class ClothingItemUpdate(BaseModel):
    """Schema for updating a clothing item (human correction)."""
    category: Optional[str] = None
    subtype: Optional[str] = None
    primary_color: Optional[str] = None
    secondary_color: Optional[str] = None
    pattern: Optional[str] = None
    fabric: Optional[str] = None
    sleeve: Optional[str] = None
    neck: Optional[str] = None
    fit: Optional[str] = None
    gender_style: Optional[str] = None
    formality: Optional[float] = None
    seasons: Optional[List[str]] = None
    vibes: Optional[List[str]] = None
    wearable_for: Optional[List[str]] = None
    avoid_for: Optional[List[str]] = None
    pairs_with: Optional[List[str]] = None
    is_verified: Optional[bool] = None


class ClothingItemResponse(BaseModel):
    """Response schema for a clothing item."""
    id: str
    image_path: str
    category: str
    subtype: Optional[str]
    primary_color: Optional[str]
    secondary_color: Optional[str]
    pattern: Optional[str]
    fabric: Optional[str]
    sleeve: Optional[str]
    neck: Optional[str]
    fit: Optional[str]
    gender_style: str
    formality: Optional[float]
    seasons: List[str]
    vibes: List[str]
    wearable_for: List[str]
    avoid_for: List[str]
    pairs_with: List[str]
    confidence: float
    is_verified: bool

    class Config:
        from_attributes = True


# === Endpoints ===

@router.get("/", response_model=List[ClothingItemResponse])
async def list_items(
    db: Session = Depends(get_db),
    category: Optional[str] = None,
    color: Optional[str] = None,
    season: Optional[str] = None,
    vibe: Optional[str] = None,
    verified_only: bool = False,
    limit: int = Query(50, le=200)
):
    """
    List all clothing items with optional filters.
    """
    query = db.query(ClothingItem)
    
    if category:
        query = query.filter(ClothingItem.category == category)
    
    if color:
        query = query.filter(
            or_(
                ClothingItem.primary_color.ilike(f"%{color}%"),
                ClothingItem.secondary_color.ilike(f"%{color}%")
            )
        )
    
    if season:
        # JSON array contains check (SQLite compatible)
        query = query.filter(ClothingItem.seasons.contains(season))
    
    if vibe:
        query = query.filter(ClothingItem.vibes.contains(vibe))
    
    if verified_only:
        query = query.filter(ClothingItem.is_verified == True)
    
    items = query.limit(limit).all()
    return [item.to_dict() for item in items]


@router.get("/constants")
async def get_constants():
    """Return valid values for dropdowns in the UI."""
    return {
        "categories": CATEGORIES,
        "patterns": PATTERNS,
        "vibes": VIBES,
        "seasons": SEASONS
    }


@router.get("/{item_id}", response_model=ClothingItemResponse)
async def get_item(item_id: str, db: Session = Depends(get_db)):
    """Get a single clothing item by ID."""
    item = db.query(ClothingItem).filter(ClothingItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    return item.to_dict()


@router.post("/", response_model=ClothingItemResponse)
async def create_item(item: ClothingItemCreate, db: Session = Depends(get_db)):
    """Create a new clothing item."""
    db_item = ClothingItem(**item.model_dump())
    db.add(db_item)
    db.commit()
    db.refresh(db_item)
    return db_item.to_dict()


@router.put("/{item_id}", response_model=ClothingItemResponse)
async def update_item(
    item_id: str, 
    updates: ClothingItemUpdate, 
    db: Session = Depends(get_db)
):
    """
    Update a clothing item (human correction).
    This is CRITICAL for fixing vision model mistakes.
    """
    item = db.query(ClothingItem).filter(ClothingItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    
    update_data = updates.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(item, key, value)
    
    db.commit()
    db.refresh(item)
    return item.to_dict()


@router.delete("/{item_id}")
async def delete_item(item_id: str, db: Session = Depends(get_db)):
    """Delete a clothing item."""
    item = db.query(ClothingItem).filter(ClothingItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    
    db.delete(item)
    db.commit()
    return {"message": "Item deleted", "id": item_id}
