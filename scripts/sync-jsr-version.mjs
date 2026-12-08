// Copies the version Changesets wrote to package.json into jsr.json, so npm and JSR release the same version
import { readFileSync, writeFileSync } from 'node:fs'

const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const jsr = readFileSync('jsr.json', 'utf8')
const updated = jsr.replace(/"version": "[^"]*"/, `"version": "${version}"`)
if (updated === jsr && !jsr.includes(`"version": "${version}"`)) throw new Error('jsr.json has no "version" field')
writeFileSync('jsr.json', updated)
