import { Transform } from 'node:stream'

function csvLine(values) {
  return values.map((value) => {
    let text = String(value ?? '')
    // Quoting alone does not stop spreadsheets from treating user text as a formula.
    if (/^(?:[ \p{Cf}]*[\t\r\n]|[\s\p{Cf}]*[=+\-@＝＋－＠])/u.test(text)) text = "'" + text
    return '"' + text.replaceAll('"', '""') + '"'
  }).join(',') + '\r\n'
}

export function createCsvTransform(columns, toRow) {
  let needsHeader = true
  return new Transform({
    writableObjectMode: true,
    transform(record, _encoding, done) {
      try {
        const row = csvLine(toRow(record))
        const header = needsHeader ? csvLine(columns) : ''
        needsHeader = false
        done(null, header + row)
      } catch (error) {
        done(error)
      }
    },
    flush(done) {
      done(null, needsHeader ? csvLine(columns) : undefined)
    },
  })
}
