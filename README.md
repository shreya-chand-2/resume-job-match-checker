# Resume-Job Match Checker

Paste a resume and a job description to see the match percentage, the matched skills, and the missing skills ranked by importance.

## How to run
1. Download this repository and extract it.
2. Open `index.html` in a browser. No installation or internet is needed.
3. Click **Load sample** for a demo.
4. Optional tests (needs Node.js): `node test.js`

## Features
- Treats aliases as one skill (JS = JavaScript), in any letter case
- Handles versions (Python 3.11, HTML5) and warns when the resume version is older
- Separates similar names (Java / JavaScript, C / C++ / C#)
- Ignores negated skills ("no experience in Docker")
- Treats "AWS or Azure" as one requirement
- Picks up listed skills that are not in the dictionary
- Understands "not required" and expands MERN / MEAN stack
- Suggests similar skills you already have, and copies a short report
- Upload or drag and drop PDF and TXT files, read locally with pdf.js
- Sub-skills count for the parent skill (GitHub proves Git and version control)
- Suggests skills often expected for the role, without changing the score
- Custom aliases, ignore list and adjustable weights

## Files
| File | Purpose |
|---|---|
| `matcher.js` | Matching logic |
| `index.html` | User interface |
| `test.js` | Tests |
| `vendor/` | pdf.js by Mozilla (Apache-2.0), used to read PDFs |

## How it works
1. Finds skills in both texts using a dictionary of aliases, longest alias first.
2. Gives each job skill a weight: required 3, mentioned 2, preferred 1. Repeated or title skills get +0.5, and soft skills count half.
3. Score = matched weight / total weight x 100.
4. Missing skills are ranked by weight, with the score gain for adding each one.

## Limitations
- English text only.
- Skills outside the dictionary are found only when written as a list.
- Complex sentences can confuse negation and importance detection.
- Scanned (image only) PDFs cannot be read; paste the text instead.
