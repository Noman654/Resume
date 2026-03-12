import re

with open('src/app/api/ingest/route.ts', 'r') as f:
    text = f.read()

old = r"%% ===== Imported Content =====[\s\S]*?\\end\{document\}`;"
new = r"""%% ===== Generated Content =====

`;

  if (resume.vault && resume.vault.length > 0) {
    const experiences = resume.vault.filter((v: any) => v.type === "experience");
    if (experiences.length > 0) {
      tex += `\\section{Experience}\n\\resumeSubHeadingListStart\n`;
      experiences.forEach((exp: any) => {
        tex += `  \\resumeSubheading{${escapeLatex(exp.company)}}{}{${escapeLatex(exp.role)}}{${escapeLatex(exp.start_date)} -- ${escapeLatex(exp.end_date)}}\n`;
        if (exp.bullets && exp.bullets.length > 0) {
          tex += `  \\resumeItemListStart\n`;
          exp.bullets.forEach((bullet: any) => {
            tex += `    \\resumeItem{${escapeLatex(bullet.text)}}\n`;
          });
          tex += `  \\resumeItemListEnd\n`;
        }
      });
      tex += `\\resumeSubHeadingListEnd\n\n`;
    }

    const education = resume.vault.filter((v: any) => v.type === "education");
    if (education.length > 0) {
      tex += `\\section{Education}\n\\resumeSubHeadingListStart\n`;
      education.forEach((edu: any) => {
        tex += `  \\resumeSubheading{${escapeLatex(edu.company)}}{}{${escapeLatex(edu.role)}}{${escapeLatex(edu.start_date)} -- ${escapeLatex(edu.end_date)}}\n`;
      });
      tex += `\\resumeSubHeadingListEnd\n\n`;
    }

    const projects = resume.vault.filter((v: any) => v.type === "project");
    if (projects.length > 0) {
      tex += `\\section{Projects}\n\\resumeSubHeadingListStart\n`;
      projects.forEach((proj: any) => {
        tex += `  \\resumeSubheading{${escapeLatex(proj.company)}}{}{${escapeLatex(proj.role)}}{${escapeLatex(proj.start_date)} -- ${escapeLatex(proj.end_date)}}\n`;
        if (proj.bullets && proj.bullets.length > 0) {
          tex += `  \\resumeItemListStart\n`;
          proj.bullets.forEach((bullet: any) => {
            tex += `    \\resumeItem{${escapeLatex(bullet.text)}}\n`;
          });
          tex += `  \\resumeItemListEnd\n`;
        }
      });
      tex += `\\resumeSubHeadingListEnd\n\n`;
    }

    const certifications = resume.vault.filter((v: any) => v.type === "certification");
    if (certifications.length > 0) {
      tex += `\\section{Certifications}\n\\resumeSubHeadingListStart\n`;
      certifications.forEach((cert: any) => {
        tex += `  \\resumeSubheading{${escapeLatex(cert.company)}}{}{${escapeLatex(cert.role)}}{${escapeLatex(cert.start_date)} -- ${escapeLatex(cert.end_date)}}\n`;
      });
      tex += `\\resumeSubHeadingListEnd\n\n`;
    }
  } else {
    // Fallback empty sections
    tex += `\\section{Experience}\n\\resumeSubHeadingListStart\n  \\resumeSubheading{Your Company}{Location}{Your Role}{Date Range}\n  \\resumeItemListStart\n    \\resumeItem{Edit this with your actual experience}\n  \\resumeItemListEnd\n\\resumeSubHeadingListEnd\n\n\\section{Education}\n\\resumeSubHeadingListStart\n  \\resumeSubheading{Your University}{Location}{Degree}{Date Range}\n\\resumeSubHeadingListEnd\n\n`;
  }

  tex += `\\section{Skills}\n\\begin{itemize}[leftmargin=0.15in, label={}]\n  \\small{\\item{\n`;

  if (resume.skills && resume.skills.length > 0) {
    const cats: Record<string, string[]> = {};
    resume.skills.forEach((s: any) => {
      const c = s.category || "general";
      if (!cats[c]) cats[c] = [];
      cats[c].push(s.name);
    });
    const lines = Object.entries(cats).map(([cat, skills]) => 
      `    \\textbf{${escapeLatex(cat.charAt(0).toUpperCase() + cat.slice(1))}}{: ${escapeLatex(skills.join(", "))}}`
    );
    tex += lines.join(" \\\\\n");
    tex += "\n";
  } else {
    tex += `    \\textbf{Languages}{: Python, JavaScript, Java} \\\\\n    \\textbf{Frameworks}{: React, Node.js, Django} \\\\\n    \\textbf{Tools}{: Git, Docker, AWS}\n`;
  }

  tex += `  }}\n\\end{itemize}\n\n\\end{document}\`;\n  return tex;"""

text = re.sub(old, new, text)
text = re.sub(r'return `\\documentclass', r'let tex = `\\documentclass', text)

with open('src/app/api/ingest/route.ts', 'w') as f:
    f.write(text)
