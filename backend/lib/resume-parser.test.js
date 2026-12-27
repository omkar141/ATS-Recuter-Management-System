import assert from "node:assert/strict";
import test from "node:test";
import { extractResumeSuggestions, parseResume, ResumeParseError } from "./resume-parser.js";

function makePdfResume() {
  const stream = "BT /F1 14 Tf 72 720 Td (Jane Doe) Tj 0 -18 Td (jane@example.com) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
  ];
  let content = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(content, "binary"));
    content += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(content, "binary");
  content += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) content += `${String(offset).padStart(10, "0")} 00000 n \n`;
  content += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(content, "binary");
}

test("extracts reviewable candidate contact suggestions from resume text", () => {
  const suggestions = extractResumeSuggestions([
    "Jane Doe | Data Engineer",
    "JANE.DOE@example.com",
    "+1 (415) 555-0100",
    "https://www.linkedin.com/in/jane-doe/",
  ].join("\n"));

  assert.deepEqual(suggestions, {
    email: "jane.doe@example.com",
    linkedin_url: "https://www.linkedin.com/in/jane-doe",
    phone: "+1 (415) 555-0100",
    first_name: "Jane",
    last_name: "Doe",
  });
});

test("extracts suggestions from a PDF resume locally", async () => {
  const suggestions = await parseResume(makePdfResume(), "application/pdf");

  assert.equal(suggestions.email, "jane@example.com");
  assert.equal(suggestions.first_name, "Jane");
  assert.equal(suggestions.last_name, "Doe");
});

test("does not mistake a job-title heading for the candidate's name", () => {
  const suggestions = extractResumeSuggestions("Senior Software Engineer\nalex@example.com");

  assert.equal(suggestions.email, "alex@example.com");
  assert.equal(suggestions.first_name, undefined);
  assert.equal(suggestions.last_name, undefined);
});

test("rejects unsupported file types with a user-safe message", async () => {
  await assert.rejects(
    parseResume(Buffer.from("resume"), "image/png"),
    (error) => error instanceof ResumeParseError && /supports PDF, DOC, and DOCX/.test(error.message),
  );
});
