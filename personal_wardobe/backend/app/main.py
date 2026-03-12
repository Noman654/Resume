"""
FastAPI Application Entry Point
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import os

from app.database import init_db
from app.routes import items, upload, mcp, profile

# Initialize FastAPI app
app = FastAPI(
    title="Personal Wardrobe API",
    description="Clothing Knowledge System with MCP access and User Profile",
    version="0.2.0"
)

# CORS middleware for frontend access
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, restrict this
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount static files for serving uploaded images
uploads_dir = os.path.join(os.path.dirname(__file__), "..", "uploads")
os.makedirs(uploads_dir, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=uploads_dir), name="uploads")

# Include routers
app.include_router(items.router, prefix="/api/items", tags=["Items"])
app.include_router(upload.router, prefix="/api/upload", tags=["Upload"])
app.include_router(mcp.router, prefix="/api/mcp", tags=["MCP Tools"])
app.include_router(profile.router, prefix="/api/profile", tags=["Profile"])


@app.on_event("startup")
async def startup_event():
    """Initialize database on startup."""
    init_db()
    print("✅ Database initialized")


@app.get("/")
async def root():
    return {
        "name": "Personal Wardrobe API",
        "version": "0.1.0",
        "status": "running"
    }


@app.get("/health")
async def health():
    return {"status": "healthy"}
