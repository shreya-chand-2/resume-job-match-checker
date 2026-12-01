// Run with: node test.js
const assert = require("assert");
const { analyze } = require("./matcher.js");

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log("PASS", name); }
  catch (e) { failed++; console.log("FAIL", name, "->", e.message); }
}
const got = (resume, jd, opt) => {
  const r = analyze(resume, jd, opt);
  return { ...r, m: (r.matched || []).map(x => x.name).sort(), x: (r.missing || []).map(x => x.name) };
};

test("JS equals JavaScript, any case", () => assert.equal(got("js", "JAVASCRIPT").score, 100));
test("versions are ignored for matching", () =>
  assert.equal(got("python3, HTML5, Angular v17, java 8+", "Skills: Python 3.11, HTML, Angular, Java").score, 100));
test("lower version gives a warning", () =>
  assert.ok(got("Python 2.7", "Python 3").matched[0].warning));
test("'3 years' is not a version", () =>
  assert.ok(!got("Python 2", "Python 3 years experience").matched[0].warning));
test("Java is not JavaScript", () => assert.deepEqual(got("JavaScript", "Java").x, ["Java"]));
test("C, C++ and C# are different", () =>
  assert.deepEqual(got("C++", "Skills: C, C++, C#").x.sort(), ["C", "C#"]));
test("normal English words are not skills", () =>
  assert.deepEqual(got("Python", "Python developer. You will go to the office, express ideas, excel in your role and rest well.").x, []));
test("node.js does not also count as JS", () => assert.deepEqual(got("Node.js", "JavaScript, Node").x, ["JavaScript"]));
test("email and domain names are not skills", () =>
  assert.deepEqual(got("mail me at a@aws.com, Python", "Python, AWS").x, ["AWS"]));
test("React.js, ReactJS and react are one", () => assert.equal(got("ReactJS", "react / React.js").score, 100));
test("React Native is not React", () => assert.deepEqual(got("React Native", "React").x, ["React"]));
test("MySQL proves SQL", () => assert.equal(got("MySQL", "SQL").score, 100));
test("'no experience in' does not count", () => assert.deepEqual(got("Python. No experience in Docker or AWS.", "Python, Docker, AWS").m, ["Python"]));
test("negation stops at 'but'", () => assert.equal(got("No experience in Java but skilled in Python", "Python").score, 100));
test("required ranks above preferred", () =>
  assert.deepEqual(got("Git", "Nice to have:\n- AWS\nRequirements:\n- Docker\n- Git").x, ["Docker", "AWS"]));
test("same line: required and a plus", () =>
  assert.deepEqual(got("Git", "AWS is a plus. Docker is required. Git.").x, ["Docker", "AWS"]));
test("AWS or Azure is one requirement", () => assert.equal(got("Azure", "Experience with AWS or Azure").score, 100));
test("unknown skill from unseen data", () => assert.deepEqual(got("Python", "Skills: Python, Solidity, Blender").x, ["Solidity", "Blender"]));
test("brackets do not create junk skills", () =>
  assert.deepEqual(got("Python", "Preferred:\n- AWS (EC2, S3)").x, ["AWS"]));
test("'not required' skill is skipped", () => assert.equal(got("Git", "Git. Docker is not required.").score, 100));
test("negation after the skill", () => assert.deepEqual(got("Python. Docker: no experience", "Python, Docker").x, ["Docker"]));
test("'do not have experience'", () => assert.deepEqual(got("I do not have experience in AWS. Python", "AWS, Python").x, ["AWS"]));
test("negation ends before 'skilled'", () => assert.equal(got("No experience in Java, skilled in Python", "Python").score, 100));
test("MERN expands to four skills", () => assert.equal(got("MongoDB, Express, React, Node.js", "MERN stack developer").score, 100));
test("known skill inside a sentence", () => assert.deepEqual(got("Python", "We need Python and Kafka experience.").x, ["Kafka"]));
test("similar skill hint", () => assert.ok(got("MySQL", "PostgreSQL").missing[0].tip));
test("unknown skills inside a sentence", () =>
  assert.deepEqual(got("Python", "Python. Experience with Snowflake and Databricks.").x.sort(), ["Databricks", "Snowflake"]));
test("degree subjects are not skills", () =>
  assert.deepEqual(got("Python", "Python. Knowledge of Computer Science is a plus.").x, []));
test("GitHub proves version control", () => assert.equal(got("GitHub", "Version control").score, 100));
test("MySQL proves databases", () => assert.equal(got("MySQL", "Knowledge of databases").score, 100));
test("sub-skill chain: PyTorch proves machine learning", () => assert.equal(got("PyTorch", "Machine Learning").score, 100));
test("parent does not prove child", () => assert.equal(got("Version control", "GitHub").score, 0));
test("umbrella word is not counted twice", () => assert.deepEqual(got("Python", "Python. Databases: MySQL").x, ["MySQL"]));
test("Microsoft role suggests GitHub without changing score", () => {
  const r = got("Python", "Microsoft internship. Python");
  assert.ok(r.suggested.some(s => s.name === "GitHub")); assert.equal(r.score, 100);
});
test("Microsoft Excel is not a Microsoft role", () => assert.deepEqual(got("x Excel", "Microsoft Excel").suggested, []));
test("custom rule", () => assert.equal(got("apache kafka", "Kafka", { custom: "Kafka = apache kafka" }).score, 100));
test("ignore list", () => assert.equal(got("Python", "Python, Docker", { ignore: "docker" }).score, 100));
test("empty input", () => assert.ok(analyze("", "Python").error));
test("JD with no skills", () => assert.ok(analyze("Python", "we are a nice company").error));
test("nothing matches gives 0", () => assert.equal(got("cooking", "Python, Docker").score, 0));
test("very large input is fast", () => {
  const t = Date.now(); got("Python Java ".repeat(2000), "Python, Docker ".repeat(500));
  assert.ok(Date.now() - t < 4000);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
