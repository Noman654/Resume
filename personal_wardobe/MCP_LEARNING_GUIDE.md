# MCP Learning Guide - Personal Wardrobe Brain

This document explains **what you built, why, and how it works**.

---

## 🎯 The Problem We're Solving

### Traditional Approach (Broken)
```
User: "What should I wear tonight?"
└─> LLM: "How about a blue shirt with beige chinos?" ❌
    └─> Problem: You don't own beige chinos!
```

**Why it fails:**
- LLM hallucinates clothing you don't own
- No connection to your actual wardrobe
- Generic advice, not personalized

### Your Solution (Grounded)
```
User: "What should I wear tonight?"
└─> LLM: calls get_wardrobe_items(vibe="evening")
    └─> Returns: [{id: "shirt_123", color: "blue"}]
        └─> LLM: calls get_matching_items("shirt_123", "pants")
            └─> Returns: [{id: "pants_456", color: "dark gray"}]
                └─> LLM: "Wear your blue shirt with dark gray pants" ✅
```

**Why it works:**
- LLM queries YOUR actual wardrobe (via tools)
- Recommendations based on what you actually own
- No hallucinations

---

## 📖 What is MCP?

**MCP = Model Context Protocol**

Think of it like this:

| Concept | Analogy |
|---------|---------|
| **LLM** | A smart assistant |
| **MCP Server** | A specialized consultant the assistant can call |
| **Tools** | Specific functions the consultant provides |
| **Your Wardrobe DB** | The consultant's knowledge base |

### Before MCP (Limited)
```
┌──────────────────────┐
│  LLM (Claude/GPT)    │
│                      │
│  Only knows:         │
│  - Training data     │
│  - Your prompt       │
└──────────────────────┘
```

### With MCP (Powerful)
```
┌──────────────────────┐
│  LLM (Claude/GPT)    │
│                      │
│  Can access:         │ ──> MCP call ──> ┌─────────────────────┐
│  - Training data     │                  │  Wardrobe Server    │
│  - Your prompt       │                  │                     │
│  - YOUR TOOLS ←──────│ <── result ───── │  get_items()        │
└──────────────────────┘                  │  get_matching()     │
                                          │  get_weather()      │
                                          └─────────────────────┘
                                                    │
                                                    ▼
                                          ┌─────────────────────┐
                                          │   SQLite Database   │
                                          │   (Your Wardrobe)   │
                                          └─────────────────────┘
```

---

## 🔧 MCP Protocol Deep Dive

MCP is a **JSON-RPC protocol** over **stdin/stdout**.

### What is JSON-RPC?

It's a simple request/response format:

**Request:**
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "get_wardrobe_items",
    "arguments": {"category": "shirt"}
  }
}
```

**Response:**
```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [{
      "type": "text",
      "text": "{\"items\": [{\"id\": \"shirt_123\", ...}]}"
    }]
  }
}
```

### Why stdin/stdout?

Because it's **universal** and **sandboxed**:

```bash
# Any program can communicate via pipes
echo '{"method":"tools/list"}' | python mcp_server.py

# Claude Desktop does this internally:
python mcp_server.py < request.json > response.json
```

---

## 🏗️ Architecture Explained

### Layer 1: The Database (Source of Truth)

**File:** `app/models/clothing.py`

```python
class ClothingItem:
    # Visual attributes (what the vision model sees)
    category = "shirt"
    primary_color = "dark green"
    pattern = "solid"
    
    # Semantic attributes (what the LLM infers)
    formality = 0.6  # 0 = casual, 1 = formal
    vibes = ["casual", "evening"]
    pairs_with = ["blue jeans", "chinos"]
```

**Why this structure?**
- Vision models extract FACTS (color, pattern)
- LLMs enrich with MEANING (formality, vibe)
- Humans correct MISTAKES (via the UI)

### Layer 2: The MCP Server (Tool Provider)

**File:** `mcp_server.py`

**Three parts:**

#### Part A: Tool Definitions
```python
TOOLS = [
    {
        "name": "get_wardrobe_items",
        "description": "Search for clothing items...",
        "inputSchema": {
            "type": "object",
            "properties": {
                "category": {"type": "string"},
                "color": {"type": "string"}
            }
        }
    }
]
```

This tells the LLM: "Here are the tools you can call."

#### Part B: Tool Implementations
```python
def tool_get_wardrobe_items(args):
    # 1. Query database
    items = db.query(ClothingItem).filter(
        ClothingItem.category == args["category"]
    ).all()
    
    # 2. Return structured data
    return {"items": [item.to_dict() for item in items]}
```

This is the actual logic that runs when the LLM calls the tool.

#### Part C: JSON-RPC Handler
```python
def handle_request(request):
    method = request["method"]
    
    if method == "tools/list":
        return {"tools": TOOLS}
    
    elif method == "tools/call":
        tool_name = request["params"]["name"]
        result = TOOL_HANDLERS[tool_name](args)
        return result
```

This translates JSON-RPC protocol into Python function calls.

### Layer 3: The Client (Claude Desktop)

**Config file:** `claude_desktop_config.json`

```json
{
  "mcpServers": {
    "wardrobe-brain": {
      "command": "python",
      "args": ["mcp_server.py"]
    }
  }
}
```

**What happens when you start Claude:**

1. Claude reads this config
2. Runs: `python mcp_server.py`
3. Sends: `{"method": "initialize"}`
4. Gets back: Server info + capabilities
5. Sends: `{"method": "tools/list"}`
6. Gets: List of 5 tools
7. Now Claude knows it can call your wardrobe tools!

---

## 🔄 Complete Request Flow

Let's trace what happens when you ask Claude:  
**"What shirts do I have?"**

```
┌────────────────────────────────────────────────────────────────────┐
│ 1. USER → CLAUDE                                                   │
│    "What shirts do I have?"                                        │
└────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌────────────────────────────────────────────────────────────────────┐
│ 2. CLAUDE → MCP SERVER (via stdin)                                │
│    {                                                               │
│      "method": "tools/call",                                       │
│      "params": {                                                   │
│        "name": "get_wardrobe_items",                               │
│        "arguments": {"category": "shirt"}                          │
│      }                                                             │
│    }                                                               │
└────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌────────────────────────────────────────────────────────────────────┐
│ 3. MCP SERVER → DATABASE                                          │
│    db.query(ClothingItem)                                          │
│      .filter(category == "shirt")                                  │
│      .all()                                                        │
└────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌────────────────────────────────────────────────────────────────────┐
│ 4. DATABASE → MCP SERVER                                          │
│    [                                                               │
│      {id: "sh123", color: "blue", pattern: "solid"},               │
│      {id: "sh456", color: "black", pattern: "checked"}             │
│    ]                                                               │
└────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌────────────────────────────────────────────────────────────────────┐
│ 5. MCP SERVER → CLAUDE (via stdout)                               │
│    {                                                               │
│      "result": {                                                   │
│        "content": [{                                               │
│          "type": "text",                                           │
│          "text": "{\"items\": [...]}}"                             │
│        }]                                                          │
│      }                                                             │
│    }                                                               │
└────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌────────────────────────────────────────────────────────────────────┐
│ 6. CLAUDE → USER                                                   │
│    "You have 2 shirts:                                             │
│     - Blue solid shirt (casual)                                    │
│     - Black checked shirt (formal)"                                │
└────────────────────────────────────────────────────────────────────┘
```

---

## 🤔 Why This Architecture?

### Alternative 1: Put everything in the prompt ❌
```
Prompt: "Here's my wardrobe: <50 clothing items in JSON>..."

Problems:
- Uses 10,000+ tokens every time
- Can't scale to 300 items
- Static snapshot (no live updates)
```

### Alternative 2: Use embeddings/RAG ❌
```
- Embed all clothes into vectors
- Semantic search on demand

Problems:
- Overkill for structured data
- Color matching fails (vectors are fuzzy)
- Can't do precise queries like "formality > 0.7"
```

### Your Solution: MCP Tools ✅
```
- LLM calls tools on-demand
- Precise SQL queries
- Minimal token usage
- Live data access
```

---

## 📚 Key Concepts to Understand

### 1. Separation of Concerns

| Layer | Job |
|-------|-----|
| **Database** | Store facts |
| **MCP Server** | Provide tools |
| **LLM** | Reason and plan |

Each does ONE thing well.

### 2. Structured Data > Embeddings

For **categorical, queryable data** (like clothes), SQL beats vectors:

```python
# SQL (exact match)
query.filter(category == "shirt", formality > 0.7)

# Vector search (fuzzy approximation)
embedding_search("formal shirt")  # might return t-shirts!
```

### 3. Human-in-the-Loop Correction

Vision models are 70-80% accurate. The **correction UI** is critical:

```
Vision says: "gray sweater"
Human corrects: "dark green cardigan"
Database stores: "dark green cardigan" ← Truth forever
```

Without this step, your system amplifies AI mistakes.

---

## 🎓 What You Learned

1. **MCP Protocol** - How LLMs call external tools via JSON-RPC
2. **Tool Design** - Intent-based vs raw database access
3. **Data Architecture** - Structured database as source of truth
4. **Vision → LLM Pipeline** - Extract facts → Enrich with semantics
5. **Human Correction Loop** - Why it prevents garbage data

---

## 🚀 Next Steps to Go Deeper

1. **Add logging** - See every MCP call Claude makes
2. **Add more tools** - `delete_item()`, `create_outfit()`
3. **Improve matching** - Color theory, weather API integration
4. **Deploy it** - Run as a service, not just local
5. **Add auth** - Multi-user support

---

## 📖 Further Reading

- [MCP Spec](https://spec.modelcontextprotocol.io/)
- [Anthropic MCP Docs](https://docs.anthropic.com/claude/docs/model-context-protocol)
- [Example MCP Servers](https://github.com/modelcontextprotocol/servers)
