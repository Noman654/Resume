# Personal Wardrobe - Clothing Knowledge System

A personal clothing knowledge base with MCP access for AI-powered styling.

## Architecture

```
├── backend/           # FastAPI server
│   ├── app/
│   │   ├── models/    # SQLAlchemy models
│   │   ├── routes/    # API endpoints
│   │   ├── services/  # Business logic
│   │   └── mcp/       # MCP tool implementations
│   └── uploads/       # Clothing images
└── frontend/          # Web UI
```

## Quick Start

```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload
```

## Features

- **Visual Ingestion**: Upload clothing photos → Extract attributes via vision model
- **Wardrobe Brain**: SQLite database storing structured clothing data
- **MCP Layer**: Intent-based tools for LLM access
- **LLM Stylist**: Weather-aware, grounded outfit recommendations
