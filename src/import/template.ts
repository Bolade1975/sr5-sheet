import { strToU8, zipSync } from 'fflate'

/** A blank Word document showing the layout the contact import reads best. */
const LINES: [text: string, heading: boolean][] = [
  ['Example Name (role, loyalty 3, connection 2)', true],
  ['Write the description here. It can be several paragraphs.', false],
  [
    'Insert one or more pictures here, “in line with text”. The first becomes the profile picture.',
    false,
  ],
  ['Second Example (role, loyalty 1)', true],
  ['Start each new contact with a line like the one above.', false],
]

export function contactTemplate(lines: [string, boolean][] = LINES): Uint8Array<ArrayBuffer> {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const body = lines
    .map(
      ([text, heading]) =>
        `<w:p><w:r>${heading ? '<w:rPr><w:b/><w:sz w:val="28"/></w:rPr>' : ''}<w:t xml:space="preserve">${esc(text)}</w:t></w:r></w:p>`,
    )
    .join('')
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  return new Uint8Array(
    zipSync({
      '[Content_Types].xml': strToU8(
        `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
      ),
      '_rels/.rels': strToU8(
        `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
      ),
      'word/document.xml': strToU8(
        `${head}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`,
      ),
    }),
  )
}
