"""
User Profile API Routes

Single-user profile management.
GET  /api/profile/           — get current profile
PUT  /api/profile/           — create or update profile
GET  /api/profile/constants  — return valid values for dropdowns
"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import Optional, List

from app.database import get_db
from app.models.user_profile import (
    UserProfile,
    GENDERS, SKIN_TONES, SKIN_TONE_COLORS, UNDERTONES,
    BODY_TYPES, PREFERRED_FITS, STYLE_OPTIONS, COMMON_COLORS
)
from pydantic import BaseModel, Field


router = APIRouter()


# === Pydantic Schemas ===

class UserProfileUpdate(BaseModel):
    """Schema for creating or updating the user profile."""
    name: Optional[str] = None
    height_cm: Optional[float] = Field(None, ge=50, le=300)
    weight_kg: Optional[float] = Field(None, ge=20, le=500)
    age: Optional[int] = Field(None, ge=1, le=120)
    shoe_size_us: Optional[float] = Field(None, ge=1, le=20)
    shoe_size_uk: Optional[float] = Field(None, ge=1, le=20)
    shoe_size_eu: Optional[float] = Field(None, ge=10, le=60)
    gender: Optional[str] = None
    skin_tone: Optional[str] = None
    undertone: Optional[str] = None
    body_type: Optional[str] = None
    preferred_fit: Optional[str] = None
    preferred_styles: Optional[List[str]] = None
    favorite_colors: Optional[List[str]] = None
    avoid_colors: Optional[List[str]] = None
    notes: Optional[str] = None


class UserProfileResponse(BaseModel):
    """Response schema for the user profile."""
    id: str
    name: Optional[str]
    height_cm: Optional[float]
    weight_kg: Optional[float]
    age: Optional[int]
    shoe_size_us: Optional[float]
    shoe_size_uk: Optional[float]
    shoe_size_eu: Optional[float]
    gender: Optional[str]
    skin_tone: Optional[str]
    undertone: Optional[str]
    body_type: Optional[str]
    preferred_fit: Optional[str]
    preferred_styles: List[str]
    favorite_colors: List[str]
    avoid_colors: List[str]
    notes: Optional[str]
    is_complete: bool

    class Config:
        from_attributes = True


# === Helper ===

PROFILE_ID = "default"  # Single-user app — always use this ID


def _calculate_completion(profile: UserProfile) -> bool:
    """Profile is 'complete' when the key fields are filled."""
    required = [
        profile.name,
        profile.height_cm,
        profile.skin_tone,
        profile.body_type,
        profile.preferred_fit,
    ]
    return all(r is not None for r in required)


# === Endpoints ===

@router.get("/", response_model=UserProfileResponse)
async def get_profile(db: Session = Depends(get_db)):
    """
    Get the current user profile.
    Returns an empty default profile if none exists yet.
    """
    profile = db.query(UserProfile).filter(UserProfile.id == PROFILE_ID).first()

    if not profile:
        # Return a default empty profile (don't save it yet)
        return {
            "id": PROFILE_ID,
            "name": None,
            "height_cm": None,
            "weight_kg": None,
            "age": None,
            "shoe_size_us": None,
            "shoe_size_uk": None,
            "shoe_size_eu": None,
            "gender": None,
            "skin_tone": None,
            "undertone": None,
            "body_type": None,
            "preferred_fit": None,
            "preferred_styles": [],
            "favorite_colors": [],
            "avoid_colors": [],
            "notes": None,
            "is_complete": False,
        }

    return profile.to_dict()


@router.put("/", response_model=UserProfileResponse)
async def upsert_profile(updates: UserProfileUpdate, db: Session = Depends(get_db)):
    """
    Create or update the user profile.
    Uses a single fixed ID (single-user app).
    """
    profile = db.query(UserProfile).filter(UserProfile.id == PROFILE_ID).first()

    if not profile:
        profile = UserProfile(id=PROFILE_ID)
        db.add(profile)

    update_data = updates.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(profile, key, value)

    # Auto-calculate shoe sizes if only one is provided
    if updates.shoe_size_us and not updates.shoe_size_uk:
        profile.shoe_size_uk = round(updates.shoe_size_us - 0.5, 1)
    if updates.shoe_size_us and not updates.shoe_size_eu:
        profile.shoe_size_eu = round(updates.shoe_size_us + 33, 1)
    if updates.shoe_size_eu and not updates.shoe_size_us:
        profile.shoe_size_us = round(updates.shoe_size_eu - 33, 1)

    profile.is_complete = _calculate_completion(profile)

    db.commit()
    db.refresh(profile)
    return profile.to_dict()


@router.get("/constants")
async def get_profile_constants():
    """Return valid values for all profile dropdowns and pickers."""
    return {
        "genders": GENDERS,
        "skin_tones": SKIN_TONES,
        "skin_tone_colors": SKIN_TONE_COLORS,
        "undertones": UNDERTONES,
        "body_types": BODY_TYPES,
        "preferred_fits": PREFERRED_FITS,
        "style_options": STYLE_OPTIONS,
        "common_colors": COMMON_COLORS,
    }
