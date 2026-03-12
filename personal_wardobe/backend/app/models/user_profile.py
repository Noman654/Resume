"""
User Profile Model

Stores personal measurements, appearance, and style preferences.
This data powers personalized outfit recommendations from the AI Stylist.
"""

from sqlalchemy import Column, String, Float, Integer, Boolean, JSON, DateTime
from sqlalchemy.orm import declarative_base
from sqlalchemy.sql import func
import uuid

from app.models.clothing import Base


def generate_id():
    return str(uuid.uuid4())[:8]


class UserProfile(Base):
    """
    Single user profile for the wardrobe owner.

    Stores physical measurements, appearance attributes, and style preferences
    so the AI Stylist can give truly personalized recommendations.
    """
    __tablename__ = "user_profiles"

    # Identity
    id = Column(String, primary_key=True, default=generate_id)
    name = Column(String, nullable=True)

    # === MEASUREMENTS ===
    height_cm = Column(Float, nullable=True)       # e.g. 183.0 (~6ft)
    weight_kg = Column(Float, nullable=True)       # e.g. 75.0
    age = Column(Integer, nullable=True)           # Exact age in years

    # Shoe sizes (all three scales for convenience)
    shoe_size_us = Column(Float, nullable=True)    # e.g. 10.5
    shoe_size_uk = Column(Float, nullable=True)    # e.g. 9.5
    shoe_size_eu = Column(Float, nullable=True)    # e.g. 44.0

    # === APPEARANCE ===
    gender = Column(String, nullable=True)         # male, female, non-binary, prefer-not-to-say
    skin_tone = Column(String, nullable=True)      # fair, light, medium, olive, tan, brown, dark
    undertone = Column(String, nullable=True)      # warm, cool, neutral

    # === BODY & FIT ===
    body_type = Column(String, nullable=True)      # slim, athletic, average, muscular, broad, curvy
    preferred_fit = Column(String, nullable=True)  # slim, regular, loose, oversized

    # === STYLE PREFERENCES ===
    preferred_styles = Column(JSON, default=list)  # ["casual", "streetwear", "minimalist", "formal"]
    favorite_colors = Column(JSON, default=list)   # ["navy", "white", "olive"]
    avoid_colors = Column(JSON, default=list)      # ["neon", "yellow"]

    # === EXTRA ===
    notes = Column(String, nullable=True)          # Free-text notes

    # Completion flag
    is_complete = Column(Boolean, default=False)

    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, onupdate=func.now())

    def __repr__(self):
        return f"<UserProfile {self.id}: {self.name or 'Unnamed'}>"

    def to_dict(self):
        """Convert to dictionary for API responses."""
        return {
            "id": self.id,
            "name": self.name,
            "height_cm": self.height_cm,
            "weight_kg": self.weight_kg,
            "age": self.age,
            "shoe_size_us": self.shoe_size_us,
            "shoe_size_uk": self.shoe_size_uk,
            "shoe_size_eu": self.shoe_size_eu,
            "gender": self.gender,
            "skin_tone": self.skin_tone,
            "undertone": self.undertone,
            "body_type": self.body_type,
            "preferred_fit": self.preferred_fit,
            "preferred_styles": self.preferred_styles or [],
            "favorite_colors": self.favorite_colors or [],
            "avoid_colors": self.avoid_colors or [],
            "notes": self.notes,
            "is_complete": self.is_complete,
        }


# === PREDEFINED CONSTANTS ===

GENDERS = ["male", "female", "non-binary", "prefer-not-to-say"]

SKIN_TONES = ["fair", "light", "medium", "olive", "tan", "brown", "dark"]

# Hex swatches for each skin tone (for the frontend picker)
SKIN_TONE_COLORS = {
    "fair": "#FDDBB4",
    "light": "#F5C89A",
    "medium": "#E0A87A",
    "olive": "#C68642",
    "tan": "#A0522D",
    "brown": "#7B3F00",
    "dark": "#4A2912",
}

UNDERTONES = ["warm", "cool", "neutral"]

BODY_TYPES = ["slim", "athletic", "average", "muscular", "broad", "curvy", "petite"]

PREFERRED_FITS = ["slim", "regular", "loose", "oversized"]

STYLE_OPTIONS = [
    "casual", "streetwear", "minimalist", "formal", "business-casual",
    "smart-casual", "sporty", "bohemian", "classic", "edgy", "preppy"
]

COMMON_COLORS = [
    "black", "white", "navy", "grey", "beige", "olive", "brown",
    "burgundy", "camel", "cream", "charcoal", "khaki", "forest green",
    "rust", "mustard", "coral", "sky blue", "lavender", "pink"
]
