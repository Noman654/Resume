// Default LaTeX resume template — Jake's Resume style, fully self-contained
// This compiles cleanly with tectonic out of the box.

import { Resume } from "../schema/resume";

export function escapeLatex(text: string): string {
  if (!text) return "";
  return text
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/[&%$#_{}~^]/g, (match) => `\\${match}`);
}

export function generateBasicTex(resume: Resume): string {
  const name = resume.profile.name || "Your Name";

  let tex = `\\documentclass[letterpaper,11pt]{article}

\\usepackage[utf8]{inputenc}
\\usepackage[T1]{fontenc}
\\usepackage[empty]{fullpage}
\\usepackage{enumitem}
\\usepackage[hidelinks]{hyperref}
\\usepackage{fancyhdr}
\\usepackage[english]{babel}
\\usepackage{tabularx}
\\usepackage{titlesec}
\\usepackage{xcolor}
\\usepackage{lmodern}

\\pagestyle{fancy}
\\fancyhf{}
\\fancyfoot{}
\\renewcommand{\\headrulewidth}{0pt}
\\renewcommand{\\footrulewidth}{0pt}

\\addtolength{\\oddsidemargin}{-0.5in}
\\addtolength{\\evensidemargin}{-0.5in}
\\addtolength{\\textwidth}{1in}
\\addtolength{\\topmargin}{-.5in}
\\addtolength{\\textheight}{1.0in}

\\urlstyle{same}
\\raggedbottom
\\raggedright
\\setlength{\\tabcolsep}{0in}

\\titleformat{\\section}{
  \\vspace{-4pt}\\scshape\\raggedright\\large
}{}{0em}{}[\\color{black}\\titlerule\\vspace{-5pt}]

\\newcommand{\\resumeSubHeadingListStart}{\\begin{itemize}[leftmargin=0.15in, label={}]}
\\newcommand{\\resumeSubHeadingListEnd}{\\end{itemize}}
\\newcommand{\\resumeSubheading}[4]{
  \\vspace{-2pt}\\item
    \\begin{tabular*}{0.97\\textwidth}[t]{l@{\\extracolsep{\\fill}}r}
      \\textbf{#1} & #2 \\\\
      \\textit{\\small#3} & \\textit{\\small #4} \\\\
    \\end{tabular*}\\vspace{-7pt}
}
\\newcommand{\\resumeItem}[1]{
  \\item\\small{#1 \\vspace{-2pt}}
}
\\newcommand{\\resumeItemListStart}{\\begin{itemize}}
\\newcommand{\\resumeItemListEnd}{\\end{itemize}\\vspace{-5pt}}

\\begin{document}

\\begin{center}
  \\textbf{\\Huge\\scshape ${escapeLatex(name)}} \\\\\\vspace{1pt}
  \\small ${resume.profile.phone || "555-555-5555"} $|$
  \\href{mailto:${resume.profile.email || "email@example.com"}}{\\underline{${resume.profile.email || "email@example.com"}}} $|$
  \\href{${resume.profile.linkedin || "https://linkedin.com/in/yourprofile"}}{\\underline{LinkedIn}} $|$
  \\href{${resume.profile.github || "https://github.com/yourgithub"}}{\\underline{GitHub}}
\\end{center}

%% ===== Generated Content =====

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

  tex += `  }}\n\\end{itemize}\n\n\\end{document}`;
  return tex;
}
