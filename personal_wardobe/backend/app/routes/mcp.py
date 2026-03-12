"""
MCP Tool Endpoints

These are the intent-based tools exposed to LLMs.
NOT raw database access — these are semantic queries.
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_
from typing import Optional, List
from pydantic import BaseModel

from app.database import get_db
from app.models.clothing import ClothingItem

router = APIRouter()


# === Request Schemas ===

class FilterRequest(BaseModel):
    """Filters for get_items tool."""
    category: Optional[str] = None
    season: Optional[str] = None
    vibe: Optional[str] = None
    formality_min: Optional[float] = None
    formality_max: Optional[float] = None
    color: Optional[str] = None


class MatchRequest(BaseModel):
    """Request for matching items."""
    item_id: str
    target_category: str


class WeatherRequest(BaseModel):
    """Weather-aware item request."""
    temperature: float  # Celsius
    is_raining: bool = False
    time_of_day: str = "day"  # morning, day, evening, night


# === MCP Tool Endpoints ===

@router.post("/get_items")
async def mcp_get_items(
    filters: FilterRequest,
    db: Session = Depends(get_db)
):
    """
    MCP Tool 1: Find items matching filters.
    
    Used by LLM to query wardrobe based on intent.
    Returns item metadata (not full images).
    """
    query = db.query(ClothingItem)
    
    if filters.category:
        query = query.filter(ClothingItem.category == filters.category)
    
    if filters.color:
        query = query.filter(
            or_(
                ClothingItem.primary_color.ilike(f"%{filters.color}%"),
                ClothingItem.secondary_color.ilike(f"%{filters.color}%")
            )
        )
    
    if filters.season:
        # SQLite JSON contains (simplified - in production use proper JSON functions)
        query = query.filter(ClothingItem.seasons.contains(f'"{filters.season}"'))
    
    if filters.vibe:
        query = query.filter(ClothingItem.vibes.contains(f'"{filters.vibe}"'))
    
    if filters.formality_min is not None:
        query = query.filter(ClothingItem.formality >= filters.formality_min)
    
    if filters.formality_max is not None:
        query = query.filter(ClothingItem.formality <= filters.formality_max)
    
    items = query.limit(20).all()
    
    return {
        "count": len(items),
        "items": [
            {
                "id": item.id,
                "category": item.category,
                "color": item.primary_color,
                "pattern": item.pattern,
                "formality": item.formality,
                "seasons": item.seasons,
                "vibes": item.vibes
            }
            for item in items
        ]
    }


@router.post("/get_matching_items")
async def mcp_get_matching_items(
    request: MatchRequest,
    db: Session = Depends(get_db)
):
    """
    MCP Tool 2: Find items that pair well with a given item.
    
    Uses the `pairs_with` field from semantic enrichment
    to find compatible items in the wardrobe.
    """
    # Get the source item
    source = db.query(ClothingItem).filter(ClothingItem.id == request.item_id).first()
    if not source:
        raise HTTPException(status_code=404, detail="Source item not found")
    
    # Query for matching items based on pairs_with suggestions
    pairs_with = source.pairs_with or []
    
    # Find items in target category
    candidates = db.query(ClothingItem).filter(
        ClothingItem.category == request.target_category
    ).all()
    
    # Score candidates based on color/pattern compatibility
    matched = []
    for item in candidates:
        score = 0
        
        # Check if this item's color matches any pairs_with suggestion
        for suggestion in pairs_with:
            if item.primary_color and suggestion.lower() in item.primary_color.lower():
                score += 2
            if item.category and suggestion.lower() in item.category.lower():
                score += 1
        
        # Similar formality bonus
        if source.formality and item.formality:
            formality_diff = abs(source.formality - item.formality)
            if formality_diff < 0.2:
                score += 2
            elif formality_diff < 0.4:
                score += 1
        
        # Season overlap bonus
        source_seasons = set(source.seasons or [])
        item_seasons = set(item.seasons or [])
        if source_seasons & item_seasons:
            score += 1
        
        matched.append({
            "id": item.id,
            "category": item.category,
            "color": item.primary_color,
            "pattern": item.pattern,
            "match_score": score
        })
    
    # Sort by match score
    matched.sort(key=lambda x: x["match_score"], reverse=True)
    
    return {
        "source_item": source.id,
        "target_category": request.target_category,
        "matches": matched[:10]  # Top 10 matches
    }


@router.get("/get_image/{item_id}")
async def mcp_get_image(item_id: str, db: Session = Depends(get_db)):
    """
    MCP Tool 3: Get image URL for an item.
    
    Returns the actual image path so LLM can show user the clothes.
    """
    item = db.query(ClothingItem).filter(ClothingItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    
    return {
        "id": item.id,
        "image_url": item.image_path,
        "category": item.category,
        "color": item.primary_color,
        "description": f"{item.primary_color or ''} {item.pattern or ''} {item.category}".strip()
    }


@router.post("/get_items_for_weather")
async def mcp_get_items_for_weather(
    request: WeatherRequest,
    db: Session = Depends(get_db)
):
    """
    MCP Tool 4: Get weather-appropriate items.
    
    Maps temperature and conditions to suitable clothing.
    """
    # Determine season based on temperature
    if request.temperature < 15:
        target_seasons = ["winter"]
        suggested_categories = ["jacket", "coat", "sweater", "hoodie"]
    elif request.temperature < 22:
        target_seasons = ["fall", "spring", "all-season"]
        suggested_categories = ["jacket", "sweater", "shirt"]
    else:
        target_seasons = ["summer", "all-season"]
        suggested_categories = ["t-shirt", "shirt", "polo", "shorts"]
    
    # Adjust for rain
    if request.is_raining:
        suggested_categories = ["jacket", "coat"] + suggested_categories
    
    # Adjust for time of day
    if request.time_of_day == "evening":
        target_vibes = ["evening", "casual"]
    elif request.time_of_day == "night":
        target_vibes = ["party", "evening", "date"]
    else:
        target_vibes = ["casual", "work"]
    
    # Query items
    query = db.query(ClothingItem)
    
    results = {
        "weather": {
            "temperature": request.temperature,
            "raining": request.is_raining,
            "time": request.time_of_day
        },
        "suggested_seasons": target_seasons,
        "suggested_vibes": target_vibes,
        "items_by_category": {}
    }
    
    for category in suggested_categories[:4]:  # Limit categories
        items = query.filter(ClothingItem.category == category).limit(5).all()
        if items:
            results["items_by_category"][category] = [
                {
                    "id": item.id,
                    "color": item.primary_color,
                    "pattern": item.pattern
                }
                for item in items
            ]
    
    return results
