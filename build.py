# Joins the source files into one page: python3 build.py
import pathlib
read = lambda f: pathlib.Path(f).read_text()
s = read("index.html").replace('<link rel="stylesheet" href="styles.css">', "<style>\n" + read("styles.css") + "</style>")
for f in ("checker.js", "app.js"):
    s = s.replace(f'<script src="{f}"></script>', "<script>\n" + read(f) + "</script>")
pathlib.Path("dist").mkdir(exist_ok=True)
pathlib.Path("dist/index.html").write_text(s)
