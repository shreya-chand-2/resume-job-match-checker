# Resume-Job Match Checker

## Setup (2 minute)
1. Zip extract karo.
2. `index.html` ko Chrome mein double-click karke kholo. Bas. Internet/install nahi chahiye.
3. Tests (optional, Node.js chahiye): `node test.js`
4. "Load sample" dabake demo dikhao.

## 60-minute plan
| Time | Kaam |
|---|---|
| 0-5 | Twist padho, decide karo kaunsa part badlega |
| 5-15 | Setup, sample run, tests |
| 15-35 | Twist implement karo + uska ek test likho |
| 35-45 | Apne 3-4 naye resume/JD se try karo, galti fix karo |
| 45-50 | Code explanation revise |
| 50-60 | Judges ka unseen input, live demo |

## Code kaise kaam karta hai
Files: `matcher.js` (logic), `index.html` (screen), `test.js` (tests).

1. **Dictionary** (`GROUPS`): har skill ke aliases. JS, ecmascript -> JavaScript.
2. **Finding** (`findSkills`): har alias ka regex, case-insensitive. Lambe alias pehle, aur use hua text dobara match nahi hota (isliye Java, JavaScript ke andar nahi milta).
3. **Versions**: regex skill ke baad ka number alag capture karta hai. Match naam se hota hai; resume ka version kam ho toh warning.
4. **Ambiguous words** (`passesContext`): C, R, Go, Excel jaise words sirf sahi context mein skill maane jaate hain.
5. **Negation** (`isNegated`): "no experience in Docker" count nahi hota.
6. **Importance** (`readLines`, `mentionLevel`): heading/sentence se required (3), mentioned (2), preferred (1). Repeat +0.5, title +0.5, soft skill half.
7. **Unknown skills** (`findUnknownSkills`): "Skills:" jaisi list se dictionary ke bahar wali skills uthata hai.
8. **OR** (`findOrGroups`): "AWS or Azure" ek hi requirement hai.
9. **Score** = matched weight / total weight x 100. **Gain** = woh skill add karne par score kitna badhega.

## Twist aaye toh kahan badlein
| Twist type | Jagah |
|---|---|
| Naya alias/skill | Screen par "Custom rules", ya `GROUPS` |
| Importance/weight badle | Screen par weights, ya `CONFIG` |
| Kisi skill ko ignore karo | Screen par "ignore" box |
| "Mandatory skill missing ho toh score cap" | `analyze` ke end mein: `missing.some(m => m.level === "required")` check karke `Math.min(score, 50)` |
| Version bhi match hona chahiye | `analyze` mein `item.warning` wali jagah: item ko `missing` mein daalo |
| Experience years | `analyze` mein dono texts par `/(\d+)\+?\s*years?/` lagao |

## Judges ke sawaal
- **AI/ML kyun nahi?** Rule-based result explainable aur repeatable hai, offline chalta hai.
- **Weights kahan se aaye?** Humara design choice hai, screen se badal sakte hain.
- **XSS?** User text `esc()` se escape hota hai.
- **Limitations?** English only. Dictionary ke bahar ki skill sirf list format mein pakdi jaati hai. Complex sentences mein negation/importance galat ho sakta hai. PDF upload nahi, text paste karo.
