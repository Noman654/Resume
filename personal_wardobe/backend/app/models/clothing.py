"""
Clothing Item Database Models

This is the WARDROBE BRAIN - the single source of truth.
Each clothing item is stored with both visual and semantic attributes.
"""

from sqlalchemy import (
    Column, String, Float, Integer, Boolean, 
    JSON, DateTime, ForeignKey, Table
)
from sqlalchemy.orm import relationship, declarative_base
from sqlalchemy.sql import func
import uuid

Base = declarative_base()


def generate_id():
    """Generate a short unique ID for clothing items."""
    return str(uuid.uuid4())[:8]


class ClothingItem(Base):
    """
    Core clothing item model.
    
    Stores both machine-extracted attributes (from vision model)
    and semantic enrichments (from LLM inference).
    """
    __tablename__ = "clothing_items"

    # Identity
    id = Column(String, primary_key=True, default=generate_id)
    image_path = Column(String, nullable=False)  # Relative path to uploaded image
    
    # === VISUAL ATTRIBUTES (from vision model) ===
    category = Column(String, nullable=False)  # shirt, pants, jacket, etc.
    subtype = Column(String, nullable=True)    # casual, formal, athletic
    
    # Colors (stored as JSON array for multi-color items)
    primary_color = Column(String, nullable=True)
    secondary_color = Column(String, nullable=True)
    
    pattern = Column(String, nullable=True)    # solid, striped, checked, floral
    fabric = Column(String, nullable=True)     # cotton, denim, wool, silk
    sleeve = Column(String, nullable=True)     # full, half, sleeveless (for tops)
    neck = Column(String, nullable=True)       # collar, crew, v-neck
    fit = Column(String, nullable=True)        # slim, regular, loose
    gender_style = Column(String, default="unisex")  # menswear, womenswear, unisex
    
    # === SEMANTIC ATTRIBUTES (from LLM enrichment) ===
    formality = Column(Float, nullable=True)   # 0.0 (casual) to 1.0 (formal)
    
    # JSON arrays for flexible multi-value attributes
    seasons = Column(JSON, default=list)       # ["winter", "monsoon"]
    vibes = Column(JSON, default=list)         # ["casual", "evening", "sporty"]
    wearable_for = Column(JSON, default=list)  # ["dinner", "travel", "date"]
    avoid_for = Column(JSON, default=list)     # ["gym", "formal office"]
    pairs_with = Column(JSON, default=list)    # ["blue jeans", "white chinos"]
    
    # === METADATA ===
    confidence = Column(Float, default=0.5)    # Vision model confidence
    is_verified = Column(Boolean, default=False)  # Human has corrected/verified
    
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, onupdate=func.now())
    
    def __repr__(self):
        return f"<ClothingItem {self.id}: {self.category} ({self.primary_color})>"
    
    def to_dict(self):
        """Convert to dictionary for API responses."""
        return {
            "id": self.id,
            "image_path": self.image_path,
            "category": self.category,
            "subtype": self.subtype,
            "primary_color": self.primary_color,
            "secondary_color": self.secondary_color,
            "pattern": self.pattern,
            "fabric": self.fabric,
            "sleeve": self.sleeve,
            "neck": self.neck,
            "fit": self.fit,
            "gender_style": self.gender_style,
            "formality": self.formality,
            "seasons": self.seasons or [],
            "vibes": self.vibes or [],
            "wearable_for": self.wearable_for or [],
            "avoid_for": self.avoid_for or [],
            "pairs_with": self.pairs_with or [],
            "confidence": self.confidence,
            "is_verified": self.is_verified,
        }


# === PREDEFINED CONSTANTS ===
# These help with validation and UI dropdowns

CATEGORIES = [
    "shirt", "t-shirt", "polo", "sweater", "hoodie", "jacket", "blazer", "coat",
    "pants", "jeans", "shorts", "chinos", "trousers",
    "dress", "skirt", "kurta", "suit",
    "shoes", "sneakers", "boots", "sandals",
    "accessory", "watch", "belt", "bag"
]

PATTERNS = ["solid", "striped", "checked", "plaid", "floral", "geometric", "printed", "camo"]

FABRICS = ["cotton", "denim", "wool", "silk", "linen", "polyester", "leather", "suede", "knit", "fleece"]

SLEEVES = ["full", "half", "short", "sleeveless", "3/4"]

FITS = ["slim", "regular", "relaxed", "loose", "oversized"]

SEASONS = ["summer", "winter", "monsoon", "spring", "fall", "all-season"]

VIBES = ["casual", "formal", "sporty", "evening", "party", "work", "travel", "date", "lounge"]
