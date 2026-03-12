import { Resume } from "./schema/resume";

export async function parseResumeWithOllama(rawText: string): Promise<Partial<Resume> | null> {
  const prompt = `You are an expert ATS resume parser. Extract the following resume text into a highly structured JSON object. 
DO NOT OUTPUT ANYTHING OTHER THAN JSON.
The JSON must follow this precise structure:
{
  "profile": {
    "name": "full name (or empty string)",
    "email": "email (or empty string)",
    "phone": "phone (or empty string)",
    "location": "location (or empty string)",
    "linkedin": "url (or empty string)",
    "github": "url (or empty string)",
    "website": "url (or empty string)"
  },
  "vault": [
    {
      "id": "unique_string",
      "type": "experience" | "education" | "project" | "certification",
      "company": "Company Name (or Institution)",
      "role": "Job Title (or Degree)",
      "start_date": "MM/YYYY",
      "end_date": "MM/YYYY or Present",
      "bullets": [
        {
          "id": "unique_string",
          "text": "Detailed bullet point text",
          "skills": ["skill1", "skill2"],
          "metrics": [{"value": "20", "unit": "%", "context": "increased sales"}],
          "quantified": true
        }
      ]
    }
  ],
  "skills": [
    {
       "id": "unique_string",
       "name": "Skill Name",
       "category": "language/framework/tool",
       "level": "beginner/intermediate/advanced/expert"
    }
  ]
}

Make sure to generate unique IDs for everything.
Ignore standard boilerplate. Focus on extracting all valid details from this text:
---
${rawText.substring(0, 10000)}
---
OUTPUT ONLY VALID JSON:`;

  try {
    const res = await fetch("http://localhost:11434/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "llama3", // Assuming user has llama3 based on tags
        prompt: prompt,
        stream: false,
        format: "json",
      }),
    });

    if (!res.ok) {
        console.error("Ollama API error:", res.status, await res.text());
        return null;
    }

    const data = await res.json();
    return JSON.parse(data.response);
  } catch (err) {
    console.error("Failed to parse resume with Ollama:", err);
    return null;
  }
}
