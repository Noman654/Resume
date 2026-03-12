"""
MCP Server - Personal Wardrobe

This is the REAL MCP server that exposes your wardrobe tools
to LLM clients like Claude Desktop, Cursor, etc.

Run with:
    python mcp_server.py

Then add to Claude Desktop config:
    {
      "mcpServers": {
        "wardrobe": {
          "command": "python",
          "args": ["/path/to/mcp_server.py"]
        }
      }
    }
"""

import json
import sys
from typing import Any

# Add app to path
sys.path.insert(0, '.')

from app.database import get_db_context, init_db
from app.models.clothing import ClothingItem
from app.models.user_profile import UserProfile
from sqlalchemy import or_


# ============================================
# MCP Protocol Implementation
# ============================================

def send_response(response: dict):
    """Send a JSON-RPC response to stdout."""
    output = json.dumps(response)
    sys.stdout.write(output + "\n")
    sys.stdout.flush()


def send_error(id: Any, code: int, message: str):
    """Send a JSON-RPC error response."""
    send_response({
        "jsonrpc": "2.0",
        "id": id,
        "error": {"code": code, "message": message}
    })


def send_result(id: Any, result: Any):
    """Send a JSON-RPC success response."""
    send_response({
        "jsonrpc": "2.0",
        "id": id,
        "result": result
    })


# ============================================
# Tool Definitions
# ============================================

TOOLS = [
    {
        "name": "get_wardrobe_items",
        "description": "Search for clothing items in the user's wardrobe. Use this to find specific types of clothes, colors, or styles.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "category": {
                    "type": "string",
                    "description": "Type of clothing: shirt, t-shirt, pants, jeans, jacket, etc."
                },
                "color": {
                    "type": "string", 
                    "description": "Color to search for (e.g., blue, dark green, white)"
                },
                "season": {
                    "type": "string",
                    "description": "Season: summer, winter, monsoon, spring, fall, all-season"
                },
                "vibe": {
                    "type": "string",
                    "description": "Style vibe: casual, formal, sporty, evening, party, work, travel, date"
                }
            }
        }
    },
    {
        "name": "get_matching_items",
        "description": "Find items that pair well with a specific clothing item. Use this to build outfits.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "item_id": {
                    "type": "string",
                    "description": "ID of the item to find matches for"
                },
                "target_category": {
                    "type": "string",
                    "description": "Category of items to match with (e.g., if item is a shirt, target could be 'pants')"
                }
            },
            "required": ["item_id", "target_category"]
        }
    },
    {
        "name": "get_item_image",
        "description": "Get the image URL for a specific clothing item to show the user.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "item_id": {
                    "type": "string",
                    "description": "ID of the item"
                }
            },
            "required": ["item_id"]
        }
    },
    {
        "name": "get_weather_appropriate_items",
        "description": "Get clothing items suitable for specific weather conditions.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "temperature": {
                    "type": "number",
                    "description": "Temperature in Celsius"
                },
                "is_raining": {
                    "type": "boolean",
                    "description": "Whether it's raining"
                },
                "time_of_day": {
                    "type": "string",
                    "enum": ["morning", "day", "evening", "night"],
                    "description": "Time of day"
                }
            },
            "required": ["temperature"]
        }
    },
    {
        "name": "get_wardrobe_summary",
        "description": "Get a summary of what's in the user's wardrobe - counts by category, colors, etc.",
        "inputSchema": {
            "type": "object",
            "properties": {}
        }
    },
    {
        "name": "get_user_profile",
        "description": "Get the user's personal profile including height, age, shoe size, skin tone, body type, and style preferences. Use this to give personalized outfit recommendations.",
        "inputSchema": {
            "type": "object",
            "properties": {}
        }
    }
]


# ============================================
# Tool Implementations
# ============================================

def tool_get_wardrobe_items(args: dict) -> dict:
    """Find items matching filters."""
    with get_db_context() as db:
        query = db.query(ClothingItem)
        
        if args.get("category"):
            query = query.filter(ClothingItem.category == args["category"])
        
        if args.get("color"):
            query = query.filter(
                or_(
                    ClothingItem.primary_color.ilike(f"%{args['color']}%"),
                    ClothingItem.secondary_color.ilike(f"%{args['color']}%")
                )
            )
        
        if args.get("season"):
            query = query.filter(ClothingItem.seasons.contains(f'"{args["season"]}"'))
        
        if args.get("vibe"):
            query = query.filter(ClothingItem.vibes.contains(f'"{args["vibe"]}"'))
        
        items = query.limit(15).all()
        
        return {
            "count": len(items),
            "items": [
                {
                    "id": item.id,
                    "category": item.category,
                    "color": item.primary_color,
                    "pattern": item.pattern,
                    "fabric": item.fabric,
                    "formality": item.formality,
                    "seasons": item.seasons or [],
                    "vibes": item.vibes or []
                }
                for item in items
            ]
        }


def tool_get_matching_items(args: dict) -> dict:
    """Find items that pair well with a given item."""
    with get_db_context() as db:
        source = db.query(ClothingItem).filter(
            ClothingItem.id == args["item_id"]
        ).first()
        
        if not source:
            return {"error": "Item not found"}
        
        candidates = db.query(ClothingItem).filter(
            ClothingItem.category == args["target_category"]
        ).all()
        
        pairs_with = source.pairs_with or []
        matched = []
        
        for item in candidates:
            score = 0
            for suggestion in pairs_with:
                if item.primary_color and suggestion.lower() in item.primary_color.lower():
                    score += 2
            
            if source.formality and item.formality:
                if abs(source.formality - item.formality) < 0.3:
                    score += 1
            
            matched.append({
                "id": item.id,
                "category": item.category,
                "color": item.primary_color,
                "match_score": score
            })
        
        matched.sort(key=lambda x: x["match_score"], reverse=True)
        
        return {
            "source_item": source.id,
            "source_description": f"{source.primary_color} {source.category}",
            "matches": matched[:8]
        }


def tool_get_item_image(args: dict) -> dict:
    """Get image URL for an item."""
    with get_db_context() as db:
        item = db.query(ClothingItem).filter(
            ClothingItem.id == args["item_id"]
        ).first()
        
        if not item:
            return {"error": "Item not found"}
        
        return {
            "id": item.id,
            "image_url": f"http://localhost:8000{item.image_path}",
            "description": f"{item.primary_color or ''} {item.pattern or ''} {item.category}".strip()
        }


def tool_get_weather_appropriate_items(args: dict) -> dict:
    """Get items suitable for weather conditions."""
    temp = args.get("temperature", 22)
    raining = args.get("is_raining", False)
    time = args.get("time_of_day", "day")
    
    if temp < 15:
        categories = ["jacket", "coat", "sweater", "hoodie"]
    elif temp < 22:
        categories = ["jacket", "sweater", "shirt"]
    else:
        categories = ["t-shirt", "shirt", "polo", "shorts"]
    
    if raining:
        categories = ["jacket", "coat"] + categories
    
    with get_db_context() as db:
        result = {"temperature": temp, "suggestions": {}}
        
        for cat in categories[:4]:
            items = db.query(ClothingItem).filter(
                ClothingItem.category == cat
            ).limit(5).all()
            
            if items:
                result["suggestions"][cat] = [
                    {"id": i.id, "color": i.primary_color}
                    for i in items
                ]
        
        return result


def tool_get_wardrobe_summary(args: dict) -> dict:
    """Get wardrobe summary stats."""
    with get_db_context() as db:
        items = db.query(ClothingItem).all()
        
        categories = {}
        colors = {}
        verified = 0
        
        for item in items:
            categories[item.category] = categories.get(item.category, 0) + 1
            if item.primary_color:
                colors[item.primary_color] = colors.get(item.primary_color, 0) + 1
            if item.is_verified:
                verified += 1
        
        return {
            "total_items": len(items),
            "verified_items": verified,
            "unverified_items": len(items) - verified,
            "by_category": categories,
            "by_color": dict(sorted(colors.items(), key=lambda x: -x[1])[:10])
        }


def tool_get_user_profile(args: dict) -> dict:
    """Get the user's personal profile for personalized recommendations."""
    with get_db_context() as db:
        profile = db.query(UserProfile).filter(UserProfile.id == "default").first()
        
        if not profile:
            return {
                "status": "no_profile",
                "message": "No user profile set up yet. Ask the user to fill in their profile in the app."
            }
        
        # Build a human-readable summary for the LLM
        height_ft = None
        if profile.height_cm:
            total_inches = profile.height_cm / 2.54
            feet = int(total_inches // 12)
            inches = round(total_inches % 12)
            height_ft = f"{feet}'{inches}\""
        
        return {
            "status": "found",
            "profile": profile.to_dict(),
            "summary": (
                f"User: {profile.name or 'Unknown'}, "
                f"Age: {profile.age or 'unknown'}, "
                f"Height: {profile.height_cm}cm ({height_ft or 'unknown'}), "
                f"Shoe size: US {profile.shoe_size_us} / EU {profile.shoe_size_eu}, "
                f"Skin tone: {profile.skin_tone} ({profile.undertone} undertone), "
                f"Body type: {profile.body_type}, "
                f"Preferred fit: {profile.preferred_fit}, "
                f"Styles: {', '.join(profile.preferred_styles or [])}, "
                f"Favorite colors: {', '.join(profile.favorite_colors or [])}, "
                f"Avoid colors: {', '.join(profile.avoid_colors or [])}"
            )
        }


# Tool dispatcher
TOOL_HANDLERS = {
    "get_wardrobe_items": tool_get_wardrobe_items,
    "get_matching_items": tool_get_matching_items,
    "get_item_image": tool_get_item_image,
    "get_weather_appropriate_items": tool_get_weather_appropriate_items,
    "get_wardrobe_summary": tool_get_wardrobe_summary,
    "get_user_profile": tool_get_user_profile,
}


# ============================================
# MCP Request Handlers
# ============================================

def handle_initialize(id: Any, params: dict):
    """Handle initialize request."""
    send_result(id, {
        "protocolVersion": "2024-11-05",
        "capabilities": {
            "tools": {}
        },
        "serverInfo": {
            "name": "wardrobe-brain",
            "version": "1.0.0"
        }
    })


def handle_tools_list(id: Any, params: dict):
    """Handle tools/list request."""
    send_result(id, {"tools": TOOLS})


def handle_tools_call(id: Any, params: dict):
    """Handle tools/call request."""
    tool_name = params.get("name")
    tool_args = params.get("arguments", {})
    
    handler = TOOL_HANDLERS.get(tool_name)
    if not handler:
        send_error(id, -32602, f"Unknown tool: {tool_name}")
        return
    
    try:
        result = handler(tool_args)
        send_result(id, {
            "content": [
                {
                    "type": "text",
                    "text": json.dumps(result, indent=2)
                }
            ]
        })
    except Exception as e:
        send_error(id, -32603, str(e))


def handle_request(request: dict):
    """Route incoming JSON-RPC requests."""
    method = request.get("method")
    id = request.get("id")
    params = request.get("params", {})
    
    if method == "initialize":
        handle_initialize(id, params)
    elif method == "notifications/initialized":
        pass  # Acknowledgment, no response needed
    elif method == "tools/list":
        handle_tools_list(id, params)
    elif method == "tools/call":
        handle_tools_call(id, params)
    else:
        if id is not None:
            send_error(id, -32601, f"Method not found: {method}")


# ============================================
# Main Loop
# ============================================

def main():
    """Main MCP server loop - reads JSON-RPC from stdin."""
    # Initialize database
    init_db()
    
    # Log to stderr (stdout is for MCP protocol)
    sys.stderr.write("🧠 Wardrobe Brain MCP Server started\n")
    sys.stderr.flush()
    
    # Read and process requests
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        
        try:
            request = json.loads(line)
            handle_request(request)
        except json.JSONDecodeError as e:
            sys.stderr.write(f"Invalid JSON: {e}\n")
            sys.stderr.flush()


if __name__ == "__main__":
    main()
