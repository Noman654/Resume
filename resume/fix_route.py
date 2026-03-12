import re

with open('src/app/api/ingest/route.ts', 'r') as f:
    text = f.read()

# Fix broken newlines in string concatenation
text = text.replace('    tex += lines.join(" \\\\\n");\n    tex += "\\n";', '    tex += lines.join(" \\\\\\\\\\n");\n    tex += "\\n";')
text = text.replace('    tex += lines.join(" \\\\\n");', '    tex += lines.join(" \\\\\\\\\\n");')
text = text.replace('tex += lines.join(" \\\n");', 'tex += lines.join(" \\\\\\\\\\n");')

text = text.replace('tex += "\\n";', 'tex += "\\n";')

text = re.sub(r'\\end\{document\}\\`;', r'\\end{document}`;', text)

with open('src/app/api/ingest/route.ts', 'w') as f:
    f.write(text)
