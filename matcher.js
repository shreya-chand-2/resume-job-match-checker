/* Resume-Job Match engine. No libraries. Runs in the browser and in Node. */
(function (root) {
  "use strict";

  // ---------- 1. Settings (change these when the twist is announced) ----------
  const CONFIG = {
    weights: { required: 3, normal: 2, preferred: 1 },
    repeatBonus: 0.5,      // skill mentioned 2+ times in the JD
    titleBonus: 0.5,       // skill present in the first line (job title)
    softMultiplier: 0.5    // soft skills count half
  };

  // ---------- 2. Skill dictionary: "Name: alias, alias" grouped by category ----------
  // A leading "~" marks an ambiguous alias that is also checked for context.
  const GROUPS = {
    language: "JavaScript: js, java script, ecmascript, es6, vanilla js; TypeScript: ts; Python: py; Java; C++: cpp, c plus plus; C#: c sharp, csharp; C; R; Go: golang; PHP; Ruby; Kotlin; Swift; Rust; Dart; Scala; MATLAB; Bash: shell scripting, shell script",
    web: "HTML; CSS; Sass: scss; Tailwind CSS: tailwind, tailwindcss; Bootstrap",
    frontend: "React: react.js, reactjs; Angular: angular.js, angularjs; Vue: vue.js, vuejs; Next.js: nextjs, next js; Redux; jQuery; Svelte",
    backend: "Node.js: nodejs, node js, node; Express: express.js, expressjs; Django; Flask; FastAPI: fast api; Spring Boot: springboot; Spring; Laravel; .NET: dotnet, asp.net, dot net; Ruby on Rails: rails; REST API: ~rest, restful, rest apis, restful api, restful apis; GraphQL; Microservices: micro services",
    mobile: "React Native; Flutter; Android; iOS",
    database: "SQL; MySQL: my sql; PostgreSQL: postgres, postgre sql; MongoDB: mongo, mongo db; SQLite; Redis; Firebase; Oracle; NoSQL: no sql",
    cloud: "AWS: amazon web services; Azure: microsoft azure; GCP: google cloud, google cloud platform",
    platform: "Kafka: apache kafka; RabbitMQ; Elasticsearch: elastic search; Hadoop; Apache Spark: pyspark; Nginx; Ansible; Keras; OpenCV; Matplotlib; Seaborn; Looker Studio; Cypress; WordPress; Photoshop; Canva; Tally; Cybersecurity: cyber security",
    devops: "Docker; Kubernetes: k8s; Git; GitHub: git hub; GitLab; CI/CD: cicd, ci cd, continuous integration; Jenkins; Linux; Terraform",
    data: "Machine Learning: ml; Deep Learning: dl; Artificial Intelligence: ai; NLP: natural language processing; Computer Vision; TensorFlow: tensor flow; PyTorch: torch; scikit-learn: sklearn, scikit learn; Pandas; NumPy; Data Analysis: data analytics; Data Visualization: data visualisation; Power BI: powerbi; Tableau; Excel: ms excel, microsoft excel; Statistics; Generative AI: genai, gen ai; LLM: llms, large language models",
    cs: "Data Structures and Algorithms: dsa, data structures & algorithms, data structures, algorithms; OOP: oops, object oriented programming, object-oriented programming; DBMS: database management; Operating Systems; Computer Networks: networking; System Design",
    tools: "Figma; Postman; Jira; Selenium; Jest; JUnit; Unit Testing: unit tests; Agile: scrum; UI/UX: ui ux, ux design, ui design",
    umbrella: "Version Control: source control; Cloud Computing: cloud platforms, cloud services; Databases: database; Frontend Frameworks: frontend framework, front end frameworks; Backend Development: back end development, backend",
    soft: "Communication: communication skills; Teamwork: team work, team player, collaboration; Problem Solving: problem-solving; Leadership; Time Management"
  };

  // Having the left skill also proves the right skill(s).
  const IMPLIES = {
    "MySQL": ["SQL"], "PostgreSQL": ["SQL"], "SQLite": ["SQL"], "MongoDB": ["NoSQL"],
    "GitHub": ["Git"], "GitLab": ["Git"], "TypeScript": ["JavaScript"],
    "Tailwind CSS": ["CSS"], "Sass": ["CSS"], "Spring Boot": ["Spring"]
  };

  // Sub-skill -> parent skill. Knowing the left one also proves the right ones.
  const PARTS = {
    "Git": ["Version Control"], "AWS": ["Cloud Computing"], "Azure": ["Cloud Computing"], "GCP": ["Cloud Computing"],
    "SQL": ["Databases"], "NoSQL": ["Databases"], "Firebase": ["Databases"], "Redis": ["Databases"], "Oracle": ["Databases"],
    "React": ["Frontend Frameworks"], "Angular": ["Frontend Frameworks"], "Vue": ["Frontend Frameworks"], "Next.js": ["React"],
    "Node.js": ["Backend Development"], "Django": ["Backend Development", "Python"], "Flask": ["Backend Development", "Python"],
    "FastAPI": ["Backend Development", "Python"], "Express": ["Node.js"], "Spring Boot": ["Backend Development"],
    "Deep Learning": ["Machine Learning"], "scikit-learn": ["Machine Learning"], "PyTorch": ["Deep Learning"],
    "TensorFlow": ["Deep Learning"], "Keras": ["Deep Learning"], "LLM": ["Generative AI"]
  };
  for (const [child, parents] of Object.entries(PARTS))
    IMPLIES[child] = [...new Set([...(IMPLIES[child] || []), ...parents])];
  const UMBRELLAS = ["Version Control", "Cloud Computing", "Databases", "Frontend Frameworks", "Backend Development"];

  // All parents of a skill, including parents of parents (GitHub -> Git -> Version Control)
  function parentsOf(name) {
    const found = [], queue = [name];
    while (queue.length)
      for (const parent of IMPLIES[queue.shift()] || [])
        if (!found.includes(parent)) { found.push(parent); queue.push(parent); }
    return found;
  }

  // Skills a role usually expects. Shown as suggestions only: they never change the score.
  const ROLE_HINTS = [
    { role: "Microsoft", when: /\bmicrosoft\b(?![ \t]+(excel|office|word|powerpoint|teams))/i, skills: ["GitHub", "Azure", "C#", ".NET"] },
    { role: "software developer", when: /\b(software|developer|sde)\b/i, skills: ["Git", "GitHub", "Data Structures and Algorithms"] },
    { role: "web developer", when: /\b(web|front[- ]?end|full[- ]?stack)\b/i, skills: ["HTML", "CSS", "JavaScript", "Git"] },
    { role: "data / ML", when: /\b(machine learning|data (scientist|science|analyst))\b/i, skills: ["Python", "SQL", "Pandas", "Git"] }
  ];

  // Similar skills: used only for a hint, they do not add to the score.
  const SIMILAR = [["MySQL", "PostgreSQL", "SQLite", "Oracle"], ["AWS", "Azure", "GCP"],
    ["React", "Angular", "Vue"], ["Django", "Flask", "FastAPI"], ["TensorFlow", "PyTorch", "Keras"],
    ["Power BI", "Tableau", "Looker Studio"], ["GitHub", "GitLab"]];

  // Stack names stand for several skills (upper case only, so "mean" is not a match).
  const expandStacks = text => text
    .replace(/\bMERN\b([ -][Ss]tack)?/g, "MongoDB, Express, React, Node.js,")
    .replace(/\bMEAN[ -][Ss]tack\b/g, "MongoDB, Express, Angular, Node.js,");

  const SKILLS = [];
  for (const [category, list] of Object.entries(GROUPS)) {
    for (const item of list.split(";")) {
      const [name, rest] = item.split(":").map(s => s.trim());
      const extra = rest ? rest.split(",").map(s => s.trim()) : [];
      const aliases = [name, ...extra.filter(a => !a.startsWith("~"))];
      extra.filter(a => a.startsWith("~")).forEach(a => aliases.push(a.slice(1)));
      SKILLS.push({ name, category, aliases });
    }
  }

  // ---------- 3. Finding skills in text ----------
  const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  function aliasRegex(alias) {
    const body = alias.toLowerCase().split(/[ \-]+/).map(escapeRe).join("[ \\t\\-]*");
    // optional version: "3", "v17", "3.11", "2.x", "8+" (but not "3 years")
    const version = "((?:[ \\t\\-]*(?:v(?:ersion)?[ \\t.]*)?(?!\\d+\\+?[ \\t]*(?:years?|yrs?|months?))\\d{1,2}(?:\\.(?:\\d+|x))*\\+?)?)";
    return new RegExp("(?<![a-z0-9_+#@])(?<![a-z0-9]\\.)" + body + version + "(?![a-z0-9_+#&])(?!\\.[a-z0-9])", "gi");
  }

  // Words that are also normal English need a list-like context.
  function passesContext(alias, text, start, end) {
    const word = text.slice(start, end);
    const before = text.slice(Math.max(0, start - 15), start);
    const after = text.slice(end, end + 15);
    const listBefore = /(^|[,\/|:;(•*\n]|\band|\bor|\bin|\bof|\bwith|\n[ \t]*-)[ \t]*$/i.test(before);
    const listAfter = /^[ \t]*([,\/|);\n]|\.(\s*\n|\s*$)|$|and\b|or\b|\()/i.test(after);
    const a = alias.toLowerCase();
    if (a === "c" || a === "r" || a === "go") {
      if (word[0] !== word[0].toUpperCase()) return false;
      return /^[ \t]*(programming|language)/i.test(after) || (listBefore && listAfter);
    }
    if (a === "express" || a === "spring" || a === "swift")
      return /^[A-Z]/.test(word) && listBefore && listAfter;
    if (a === "rest") return word === "REST";
    if (a === "excel") return /^(Excel|EXCEL)/.test(word) && !/^[ \t]+(in|at)\b/i.test(after);
    return true;
  }

  // Longest alias first, so "JavaScript" wins over "Java" and "React Native" over "React".
  function findSkills(text, skills) {
    const patterns = [];
    skills.forEach(s => s.aliases.forEach(alias => patterns.push({ skill: s, alias })));
    patterns.sort((a, b) => b.alias.length - a.alias.length);

    const used = new Array(text.length).fill(false);
    const hits = [];
    for (const { skill, alias } of patterns) {
      const re = aliasRegex(alias);
      let m;
      while ((m = re.exec(text)) !== null) {
        const start = m.index, end = start + m[0].length;
        if (used.slice(start, end).some(Boolean)) continue;
        if (!passesContext(alias, text, start, end)) continue;
        used.fill(true, start, end);
        const version = (m[m.length - 1] || "").replace(/^[ \t\-]*(v(ersion)?[ \t.]*)?/i, "");
        hits.push({ name: skill.name, category: skill.category, start, end, found: m[0].trim(), version });
      }
    }
    return hits.sort((a, b) => a.start - b.start);
  }

  // ---------- 4. "No experience in X" must not count ----------
  const NEGATION = /\b(no (prior |hands[- ]on )?(experience|knowledge|exposure)|not (yet )?(familiar|experienced|proficient)|(do|does) not (have|know)|don'?t have|never (used|worked)|want(ing)? to learn|looking to learn|plan(ning)? to learn|yet to learn|currently learning|don'?t know)\b/i;

  // Negation written after the skill: "Docker is not required", "Docker: no experience"
  const NEGATED_AFTER = /^(?:[ \t]*(?:,|\/|\band\b|\bor\b)[ \t]*[\w+#]+)*[ \t]*(?::|-|\bis\b|\bare\b)[ \t]*(?:no (?:prior )?(?:experience|knowledge)|not (?:required|needed|necessary|mandatory|known|learnt|learned))/i;

  function isNegated(text, hit) {
    const before = text.slice(0, hit.start)
      .split(/\.(?=\s)|[;!?\n]|\bbut\b|\bhowever\b|,[ \t]*(?=(?:skilled|proficient|experienced|strong|good|worked|know|familiar|i )\b)/i).pop();
    const after = text.slice(hit.end).split(/\.(?=\s)|[;!?\n]/)[0];
    return NEGATION.test(before) || NEGATED_AFTER.test(after);
  }

  // ---------- 5. Importance of each skill mention in the JD ----------
  const PREFERRED = /nice[- ]to[- ]have|good[- ]to[- ]have|preferred|bonus|\ba plus\b|optional|desirable|advantage/i;
  const REQUIRED = /\bmust\b|required|requirements?|mandatory|essential|minimum qualification|strong/i;
  const NEUTRAL_HEADING = /responsibilit|about|role|description|benefits|what you|we offer|skills|stack/i;

  const levelOf = s => PREFERRED.test(s) ? "preferred" : REQUIRED.test(s) ? "required" : null;

  function readLines(text) {
    let offset = 0, section = "normal";
    return text.split("\n").map(line => {
      const start = offset;
      offset += line.length + 1;
      const t = line.trim();
      const isHeading = t.length > 0 && t.length < 45 && (/:$/.test(t) ||
        (!/[,.]/.test(t) && findSkills(t, SKILLS).length === 0 && (levelOf(t) || NEUTRAL_HEADING.test(t))));
      if (isHeading) section = levelOf(t) || "normal";
      return { line, start, section, isHeading };
    });
  }

  function mentionLevel(lines, hit) {
    const info = [...lines].reverse().find(l => l.start <= hit.start);
    const pos = hit.start - info.start;
    const parts = (s, splitter) => {           // piece of s that contains position pos
      let from = 0;
      for (const piece of s.split(splitter)) {
        if (pos <= from + piece.length) return { piece, from };
        from += piece.length + 1;
      }
      return { piece: s, from: 0 };
    };
    const sentence = parts(info.line, /[;!?]|\.(?=\s)/);
    const label = (sentence.piece.match(/^[^:]{0,40}:/) || [""])[0];   // "Required: a, b"
    if (levelOf(label)) return levelOf(label);
    const s = sentence.piece;
    if (PREFERRED.test(s) && REQUIRED.test(s)) {
      const clause = info.line.split(/[,;]|\.(?=\s)/);
      let from = 0;
      for (const c of clause) {
        if (pos <= from + c.length) return levelOf(c) || info.section;
        from += c.length + 1;
      }
    }
    return levelOf(s) || info.section;
  }

  // ---------- 6. Skills that are not in the dictionary (unseen data) ----------
  const LIST_LABEL = /skills|stack|technolog|tools|requirements?|must|nice|good to have|preferred|required|frameworks|languages|databases/i;
  const FILLER = /^(and|or|etc|more|other|others|similar|any|the|a|an)$/i;
  const PROSE = /\b(experience|knowledge|ability|years?|degree|team|work|we|you|our|with|of|in|for|to|is|are|be|good|excellent|understanding|familiarity|candidate|related|field)\b/i;

  function findUnknownSkills(lines) {
    const names = new Map();
    let listSection = false;
    for (const { line, isHeading } of lines) {
      if (isHeading) { listSection = LIST_LABEL.test(line); continue; }
      const label = line.match(/^[\s\-*•]*([^:]{2,40}):(.*)$/);
      let body = null;
      if (label && LIST_LABEL.test(label[1])) body = label[2];
      else if (!label && listSection) body = line;
      if (body === null) continue;
      const items = body.replace(/\([^)]*\)/g, "").replace(/^[\s\-*•]+/, "").split(/[,;|•]|\band\b|\bor\b/i)
        .map(x => x.replace(/\b(is )?(a plus|preferred|required|mandatory)\b/gi, "").replace(/\.$/, "").trim())
        .filter(Boolean);
      if (items.length < 2 && !/^\s*[\-*•]/.test(line)) continue;
      for (const item of items) {
        const name = item.replace(/\s+v?\d+(\.\d+)*\+?$/i, "").trim();
        if (name.length < 2 || name.split(/\s+/).length > 3) continue;
        if (!/^[A-Z.]|[A-Z+#]/.test(name) || FILLER.test(name) || PROSE.test(name)) continue;
        if (findSkills(name, SKILLS).length) continue;
        names.set(name.toLowerCase(), name);
      }
    }
    // Also read sentences like "experience with Snowflake and Databricks"
    const PHRASE = /\b(?:experience|knowledge|proficiency|proficient|familiarity|familiar|expertise|hands[- ]on)[ \t]+(?:with|in|of)[ \t]+([^.;:\n()]+)/gi;
    const NOT_SKILL = /^(computer|science|software|engineering|english|hindi|web|the|a|an|this|that|similar|related|modern|basic)\b/i;
    for (const { line } of lines) {
      for (const [, phrase] of line.matchAll(PHRASE)) {
        for (const part of phrase.split(/,|\/|\band\b|\bor\b/i)) {
          const name = part.trim().replace(/[ \t]+(is|are|would|will)\b.*$/i, "");
          const properNoun = /^[A-Z][\w+#.-]*([ \t][A-Z][\w+#.-]*)?$/.test(name);
          if (name.length > 1 && properNoun && !NOT_SKILL.test(name) && !PROSE.test(name) && !findSkills(name, SKILLS).length)
            names.set(name.toLowerCase(), name);
        }
      }
    }

    return [...names.values()].map(n => ({ name: n, category: "other", aliases: [n] }));
  }

  // User-added rules, one per line: "Name = alias1, alias2"
  function parseCustom(rules) {
    return (rules || "").split("\n").map(l => l.split("=")).filter(p => p[0].trim()).map(p => {
      const name = p[0].trim();
      const aliases = [name, ...(p[1] || "").split(",").map(a => a.trim()).filter(Boolean)];
      return { name, category: "other", aliases };
    });
  }

  function mergeSkills(base, extra) {
    const list = base.map(s => ({ ...s, aliases: [...s.aliases] }));
    for (const e of extra) {
      const same = list.find(s => s.name.toLowerCase() === e.name.toLowerCase());
      if (same) same.aliases.push(...e.aliases); else list.push(e);
    }
    return list;
  }

  // ---------- 7. "AWS or Azure" is ONE requirement ----------
  function findOrGroups(text, hits) {
    const groups = [];
    let chain = hits.slice(0, 1), hasOr = false;
    const close = () => { if (hasOr) groups.push(chain); };
    for (let i = 1; i < hits.length; i++) {
      const prev = hits[i - 1], cur = hits[i];
      const gap = text.slice(prev.end, cur.start);
      const isOr = /^[ \t]*,?[ \t]*or[ \t]+$/i.test(gap);
      const isComma = /^[ \t]*,[ \t]*$/.test(gap);
      if ((isOr || isComma) && prev.category === cur.category) { chain.push(cur); hasOr = hasOr || isOr; }
      else { close(); chain = [cur]; hasOr = false; }
    }
    close();
    return groups;
  }

  // ---------- 8. Main function ----------
  function analyze(resume, jd, options = {}) {
    const config = { ...CONFIG, ...options, weights: { ...CONFIG.weights, ...options.weights } };
    const clean = s => String(s || "").normalize("NFKC").replace(/\r/g, "").replace(/[\u2010-\u2015]/g, "-");
    resume = expandStacks(clean(resume));
    jd = expandStacks(clean(jd));
    if (!resume.trim() || !jd.trim()) return { error: "Please paste both the resume and the job description." };

    const base = mergeSkills(SKILLS, parseCustom(options.custom));
    const lines = readLines(jd);
    const skills = mergeSkills(base, findUnknownSkills(lines));
    const ignored = new Set((options.ignore || "").toLowerCase().split(/[,\n]/).map(s => s.trim()).filter(Boolean));

    const jdHits = findSkills(jd, skills).filter(h => !ignored.has(h.name.toLowerCase()) && !isNegated(jd, h));
    if (!jdHits.length) return { error: "No skills found in the job description. Add them under Custom rules." };

    // What the resume proves
    const resumeHits = findSkills(resume, skills);
    const have = new Map(), negated = new Set();
    for (const h of resumeHits) {
      if (isNegated(resume, h)) { negated.add(h.name); continue; }
      if (!have.has(h.name)) have.set(h.name, { as: h.found, version: h.version, via: null });
    }
    for (const [name, info] of [...have])
      for (const implied of parentsOf(name))
        if (!have.has(implied)) have.set(implied, { as: info.as, version: "", via: name });
    have.forEach((_, name) => negated.delete(name));

    // What the job wants
    const wanted = new Map();
    const title = lines.find(l => l.line.trim());
    for (const h of jdHits) {
      const w = wanted.get(h.name) || { name: h.name, category: h.category, count: 0, level: "preferred", inTitle: false, version: "", first: h.start };
      w.count++;
      const level = mentionLevel(lines, h);
      if (config.weights[level] === undefined) continue;
      if (w.count === 1 || config.weights[level] > config.weights[w.level]) w.level = level;
      if (h.start < title.start + title.line.length) w.inTitle = true;
      if (h.version) w.version = h.version;
      wanted.set(h.name, w);
    }

    // "Databases: MySQL" asks for MySQL, so do not count the umbrella word again
    for (const umbrella of UMBRELLAS)
      if ([...wanted.keys()].some(n => parentsOf(n).includes(umbrella))) wanted.delete(umbrella);

    // Build requirements (alternatives are merged into one)
    const requirements = [], grouped = new Set();
    for (const group of findOrGroups(jd, jdHits)) {
      const names = [...new Set(group.map(h => h.name))]
        .filter(n => !grouped.has(n) && wanted.has(n) && wanted.get(n).count === 1);
      if (names.length < 2) continue;
      names.forEach(n => grouped.add(n));
      requirements.push(names.map(n => wanted.get(n)));
    }
    wanted.forEach(w => { if (!grouped.has(w.name)) requirements.push([w]); });

    const matched = [], missing = [];
    for (const options_ of requirements) {
      const main = options_[0];
      let weight = config.weights[main.level];
      const reasons = [main.level === "normal" ? "mentioned" : main.level];
      if (options_.some(o => o.count > 1)) { weight += config.repeatBonus; reasons.push("repeated " + main.count + "x"); }
      if (options_.some(o => o.inTitle)) { weight += config.titleBonus; reasons.push("in job title"); }
      if (main.category === "soft") { weight *= config.softMultiplier; reasons.push("soft skill"); }

      const owned = options_.find(o => have.has(o.name));
      const item = { name: options_.map(o => o.name).join(" or "), weight, level: main.level, reasons, first: main.first, count: main.count };
      if (owned) {
        const info = have.get(owned.name);
        item.name = owned.name;
        item.note = info.via ? "proved by " + info.via
          : info.as.toLowerCase() !== owned.name.toLowerCase() ? 'written as "' + info.as + '"' : "";
        if (owned.version && info.version && parseFloat(info.version) < parseFloat(owned.version))
          item.warning = "job asks " + owned.version + ", resume shows " + info.version;
        if (options_.length > 1) item.reasons.push("one of: " + options_.map(o => o.name).join(" / "));
        matched.push(item);
      } else {
        if (options_.some(o => negated.has(o.name))) item.warning = "resume says you have not learnt this yet";
        const names = options_.map(o => o.name);
        const close = SIMILAR.filter(g => names.some(n => g.includes(n))).flat().find(n => have.has(n));
        if (close) item.tip = "you know " + close + ", which is similar: mention it";
        missing.push(item);
      }
    }

    const sum = list => list.reduce((t, x) => t + x.weight, 0);
    const total = sum(matched) + sum(missing);
    if (!total) return { error: "All weights are zero. Check the importance settings." };
    const rank = (a, b) => b.weight - a.weight || b.count - a.count || a.first - b.first;
    matched.sort(rank);
    missing.sort(rank);
    missing.forEach(m => m.gain = Math.round(100 * (sum(matched) + m.weight) / total) - Math.round(100 * sum(matched) / total));

    const extra = [...have.keys()].filter(n => !wanted.has(n) && !UMBRELLAS.includes(n));
    const suggested = new Map();
    for (const hint of ROLE_HINTS) {
      if (!hint.when.test(jd)) continue;
      for (const name of hint.skills)
        if (!wanted.has(name) && !have.has(name) && !ignored.has(name.toLowerCase()) && !suggested.has(name))
          suggested.set(name, hint.role);
    }
    return {
      score: Math.round(100 * sum(matched) / total),
      earned: sum(matched), total, matched, missing, extra,
      suggested: [...suggested].map(([name, role]) => ({ name, role }))
    };
  }

  const api = { analyze, CONFIG };
  if (typeof module !== "undefined") module.exports = api;
  else root.Matcher = api;
})(this);
