import sys
import json
import urllib.request
from pypdf import PdfReader

def extract_pdf_data(pdf_path, model="llama3"):
    try:
        reader = PdfReader(pdf_path)
        text = ""
        for page in reader.pages:
            text += page.extract_text() + "\n"
        
        prompt = f"""You are an expert ATS resume parser. Extract the following resume text into a highly structured JSON object. 
DO NOT OUTPUT ANYTHING OTHER THAN JSON.
The JSON must follow this precise structure:
{{
  "profile": {{
    "name": "full name (or empty string)",
    "email": "email (or empty string)",
    "phone": "phone (or empty string)",
    "location": "location (or empty string)",
    "linkedin": "url (or empty string)",
    "github": "url (or empty string)",
    "website": "url (or empty string)"
  }},
  "vault": [
    {{
      "id": "unique_string",
      "type": "experience",
      "company": "Company Name (or Institution)",
      "role": "Job Title (or Degree)",
      "start_date": "MM/YYYY",
      "end_date": "MM/YYYY or Present",
      "bullets": [
        {{
          "id": "unique_string",
          "text": "Detailed bullet point text",
          "skills": ["skill1", "skill2"],
          "metrics": [{{"value": "20", "unit": "%", "context": "increased sales"}}],
          "quantified": true
        }}
      ]
    }}
  ],
  "skills": [
    {{
       "id": "unique_string",
       "name": "Skill Name",
       "category": "language/framework/tool",
       "level": "beginner/intermediate/advanced/expert"
    }}
  ]
}}

Make sure to generate unique IDs for everything.
Ignore standard boilerplate. Focus on extracting all valid details from this text:
---
{text[:10000]}
---
OUTPUT ONLY VALID JSON:"""

        data = json.dumps({
            'model': model,
            'prompt': prompt,
            'stream': False,
            'format': 'json'
        }).encode('utf-8')

        req = urllib.request.Request('http://localhost:11434/api/generate', data=data, headers={'Content-Type': 'application/json'})
        response = urllib.request.urlopen(req)
        result = json.loads(response.read().decode('utf-8'))
        
        # print the purely extracted JSON so stdout can be captured by Node
        print(result['response'])
        
    except Exception as e:
        print(json.dumps({"error": str(e)}))
        sys.exit(1)

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(json.dumps({"error": "No PDF path provided"}))
        sys.exit(1)
    
    extract_pdf_data(sys.argv[1])
