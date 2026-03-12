"""
Vision Service

Extracts clothing attributes from images using Ollama vision models.
"""

import httpx
import json
import base64
from typing import Optional
import os

# Ollama API endpoint
OLLAMA_URL = os.getenv("OLLAMA_URL", "http://localhost:11434")


async def extract_attributes(image_path: str) -> dict:
    """
    Extract clothing attributes from an image using a vision model.
    
    Step 1: Raw attribute extraction (vision model)
    Step 2: Semantic enrichment (text LLM)
    """
    
    # Read and encode image
    with open(image_path, "rb") as f:
        image_data = base64.b64encode(f.read()).decode("utf-8")
    
    # Step 1: Vision extraction
    vision_prompt = """Analyze this clothing item image and extract attributes.
Return a JSON object with these fields:
- garment_type: (e.g., shirt, pants, jacket, dress, t-shirt)
- sleeve: (full, half, short, sleeveless, or null if not applicable)
- neck: (collar, crew, v-neck, round, or null)
- primary_color: (the main color)
- secondary_color: (second color if any, or null)
- pattern: (solid, striped, checked, floral, printed, or null)
- fabric_guess: (cotton, denim, wool, silk, polyester, leather, or your best guess)
- fit_guess: (slim, regular, loose, or your best guess)
- gender_style: (menswear, womenswear, or unisex)

Return ONLY valid JSON, no other text."""

    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            # Try vision model (LLaVA or similar)
            response = await client.post(
                f"{OLLAMA_URL}/api/generate",
                json={
                    "model": "llava",  # or "llava:13b", "bakllava", etc.
                    "prompt": vision_prompt,
                    "images": [image_data],
                    "stream": False,
                    "format": "json"
                }
            )
            
            if response.status_code != 200:
                raise Exception(f"Ollama API error: {response.status_code}")
            
            result = response.json()
            vision_output = json.loads(result.get("response", "{}"))
            
    except Exception as e:
        print(f"Vision extraction error: {e}")
        # Return default attributes if vision fails
        return {
            "category": "unknown",
            "confidence": 0.0
        }
    
    # Step 2: Semantic enrichment
    enrichment_prompt = f"""Based on these clothing attributes, infer styling information:

Attributes: {json.dumps(vision_output)}

Return a JSON object with:
- formality: float from 0.0 (very casual) to 1.0 (very formal)
- seasons: array of suitable seasons ["summer", "winter", "monsoon", "spring", "fall", "all-season"]
- vibes: array of style vibes ["casual", "formal", "sporty", "evening", "party", "work", "travel", "date", "lounge"]
- wearable_for: array of occasions ["dinner", "travel", "date", "gym", "office", "beach", "wedding"]
- avoid_for: array of occasions where this wouldn't work
- pairs_with: array of items that would go well (e.g., "blue jeans", "white sneakers")

Return ONLY valid JSON."""

    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(
                f"{OLLAMA_URL}/api/generate",
                json={
                    "model": "llama3",  # or mistral, etc.
                    "prompt": enrichment_prompt,
                    "stream": False,
                    "format": "json"
                }
            )
            
            if response.status_code == 200:
                result = response.json()
                enrichment = json.loads(result.get("response", "{}"))
            else:
                enrichment = {}
                
    except Exception as e:
        print(f"Enrichment error: {e}")
        enrichment = {}
    
    # Combine vision output with enrichment
    return {
        "category": vision_output.get("garment_type", "unknown"),
        "subtype": None,
        "primary_color": vision_output.get("primary_color"),
        "secondary_color": vision_output.get("secondary_color"),
        "pattern": vision_output.get("pattern"),
        "fabric": vision_output.get("fabric_guess"),
        "sleeve": vision_output.get("sleeve"),
        "neck": vision_output.get("neck"),
        "fit": vision_output.get("fit_guess"),
        "gender_style": vision_output.get("gender_style", "unisex"),
        "formality": enrichment.get("formality"),
        "seasons": enrichment.get("seasons", []),
        "vibes": enrichment.get("vibes", []),
        "wearable_for": enrichment.get("wearable_for", []),
        "avoid_for": enrichment.get("avoid_for", []),
        "pairs_with": enrichment.get("pairs_with", []),
        "confidence": 0.7  # Default confidence for successful extraction
    }


async def check_ollama_available() -> bool:
    """Check if Ollama is running and has required models."""
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            response = await client.get(f"{OLLAMA_URL}/api/tags")
            if response.status_code == 200:
                models = response.json().get("models", [])
                model_names = [m.get("name", "") for m in models]
                has_vision = any("llava" in n or "bakllava" in n for n in model_names)
                has_llm = any("llama" in n or "mistral" in n for n in model_names)
                return has_vision and has_llm
    except:
        pass
    return False
