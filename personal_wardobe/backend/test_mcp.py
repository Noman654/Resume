#!/usr/bin/env python3
"""
MCP Test Client - Interactive testing for the Wardrobe Brain MCP server

Usage:
    python test_mcp.py
"""

import subprocess
import json

MCP_SERVER = "python mcp_server.py"

def call_mcp(method: str, params: dict = None, id: int = 1) -> dict:
    """Send a request to the MCP server and get response."""
    request = {
        "jsonrpc": "2.0",
        "id": id,
        "method": method,
        "params": params or {}
    }
    
    process = subprocess.Popen(
        MCP_SERVER,
        shell=True,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True
    )
    
    stdout, stderr = process.communicate(input=json.dumps(request) + "\n")
    
    if stdout.strip():
        return json.loads(stdout.strip())
    return {"error": stderr}


def test_initialize():
    """Test server initialization."""
    print("\n📋 Testing: initialize")
    print("-" * 40)
    result = call_mcp("initialize")
    print(json.dumps(result, indent=2))
    return result


def test_list_tools():
    """List available tools."""
    print("\n📋 Testing: tools/list")
    print("-" * 40)
    result = call_mcp("tools/list")
    
    if "result" in result and "tools" in result["result"]:
        tools = result["result"]["tools"]
        print(f"Found {len(tools)} tools:\n")
        for tool in tools:
            print(f"  🔧 {tool['name']}")
            print(f"     {tool['description'][:60]}...")
            print()
    else:
        print(json.dumps(result, indent=2))
    
    return result


def test_call_tool(tool_name: str, arguments: dict):
    """Call a specific tool."""
    print(f"\n📋 Testing: tools/call -> {tool_name}")
    print(f"   Arguments: {arguments}")
    print("-" * 40)
    
    result = call_mcp("tools/call", {
        "name": tool_name,
        "arguments": arguments
    })
    
    if "result" in result and "content" in result["result"]:
        content = result["result"]["content"][0]["text"]
        print(json.dumps(json.loads(content), indent=2))
    else:
        print(json.dumps(result, indent=2))
    
    return result


def main():
    print("=" * 50)
    print("  🧠 Wardrobe Brain MCP Test Client")
    print("=" * 50)
    
    # Test 1: Initialize
    test_initialize()
    
    # Test 2: List tools  
    test_list_tools()
    
    # Test 3: Get wardrobe summary (works even with empty DB)
    test_call_tool("get_wardrobe_summary", {})
    
    # Test 4: Search items
    test_call_tool("get_wardrobe_items", {
        "category": "shirt"
    })
    
    # Test 5: Weather-based recommendations
    test_call_tool("get_weather_appropriate_items", {
        "temperature": 18,
        "is_raining": False,
        "time_of_day": "evening"
    })
    
    print("\n" + "=" * 50)
    print("  ✅ All tests completed!")
    print("=" * 50)


if __name__ == "__main__":
    main()
