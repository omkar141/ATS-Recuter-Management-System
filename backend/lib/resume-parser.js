import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import mammoth from "mammoth";
import WordExtractor from "word-extractor";

const maximumFileSize = 10 * 1024 * 1024;
const maximumPdfPages = 40;
const maximumTextLength = 200_000;

export class ResumeParseError extends Error {
  constructor(message) {
    super(message);
    this.name = "ResumeParseError";
  }
}

export function extractResumeSuggestions(sourceText) {
  const text = sourceText.slice(0, maximumTextLength).replace(/\u0000/g, "");
  const suggestions = {};
  const email = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0];
  if (email) suggestions.email = email.toLowerCase();

  const linkedin = text.match(/https?:\/\/(?:www\.)?linkedin\.com\/in\/[A-Z0-9_%.-]+\/?/i)?.[0];
  if (linkedin) suggestions.linkedin_url = linkedin.replace(/^http:/i, "https:").replace(/\/+$/, "");

  let phone;
  const phoneCandidates = text.matchAll(/(?:\+\s?\d{1,3}[\s().-]?)?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3,4}[\s.-]?\d{3,4}/g);
  for (const [candidate] of phoneCandidates) {
    const digits = candidate.replace(/\D/g, "");
    if (digits.length >= 7 && digits.length <= 15) {
      phone = candidate.trim();
      suggestions.phone = phone;
      break;
    }
  }

  const titleWords = /\b(resume|curriculum|vitae|senior|junior|software|engineer|developer|architect|consultant|analyst|manager|recruiter|designer|director|professional|profile)\b/i;
  const nameText = text
    .replace(email ?? "", "\n")
    .replace(linkedin ?? "", "\n")
    .replace(phone ?? "", "\n");
  for (const line of nameText.split(/\r?\n/).map((value) => value.trim()).filter(Boolean).slice(0, 10)) {
    const nameLine = line.split(/[|•]/, 1)[0].trim();
    if (nameLine.length > 80 || /[@:/\\\d]/.test(nameLine) || titleWords.test(nameLine)) continue;
    const parts = nameLine.split(/\s+/).filter(Boolean);
    if (parts.length < 2 || parts.length > 4 || parts.some((part) => !/^[A-Za-z][A-Za-z.'’-]*$/.test(part))) continue;
    suggestions.first_name = parts[0];
    if (parts.length === 3) suggestions.middle_name = parts[1];
    suggestions.last_name = parts.at(-1);
    break;
  }

  return suggestions;
}

async function extractPdfText(buffer) {
  const loadingTask = getDocument({
    data: new Uint8Array(buffer),
    isEvalSupported: false,
    useSystemFonts: true,
  });
  const document = await loadingTask.promise;
  try {
    if (document.numPages > maximumPdfPages) {
      throw new ResumeParseError(`Resume parsing is limited to ${maximumPdfPages} PDF pages.`);
    }
    const pages = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      pages.push(content.items.map((item) => "str" in item ? item.str : "").join(" "));
      if (pages.join("\n").length >= maximumTextLength) break;
    }
    return pages.join("\n");
  } finally {
    await document.destroy();
  }
}

export async function parseResume(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0 || buffer.length > maximumFileSize) {
    throw new ResumeParseError("The resume is empty or exceeds the 10 MB limit.");
  }

  let text;
  try {
    if (mimeType === "application/pdf") {
      text = await extractPdfText(buffer);
    } else if (mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
      ({ value: text } = await mammoth.extractRawText({ buffer }));
    } else if (mimeType === "application/msword") {
      const document = await new WordExtractor().extract(buffer);
      text = document.getBody();
    } else {
      throw new ResumeParseError("Automatic resume prefill supports PDF, DOC, and DOCX files.");
    }
  } catch (error) {
    if (error instanceof ResumeParseError) throw error;
    throw new ResumeParseError("The resume text could not be extracted. Complete the profile fields manually.");
  }

  const suggestions = extractResumeSuggestions(typeof text === "string" ? text : "");
  if (Object.keys(suggestions).length === 0) {
    throw new ResumeParseError("No candidate contact details were detected. Complete the profile fields manually.");
  }
  return suggestions;
}
