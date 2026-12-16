import { copyFileSync, mkdirSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

mkdirSync('public/ocr', { recursive: true })
for (const [source, name] of [
  ['tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract-core-lstm.wasm.js'],
  ...['eng', 'hin', 'tel'].map(language => [
    `@tesseract.js-data/${language}/4.0.0_best_int/${language}.traineddata.gz`,
    `${language}.traineddata.gz`,
  ]),
]) {
  copyFileSync(`node_modules/${source}`, `public/ocr/${name}`)
}

export default defineConfig({ plugins: [react()] })
