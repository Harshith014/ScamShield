# ScamShield

ScamShield helps you assess an unexpected payment request, job offer, email, or link before you act on it. Paste the text or address, or select a screenshot. The scanner explains the warning signs it finds and suggests a way to verify the request.

All scans run in the browser. The deployed application serves static files and requires no API keys, accounts, database, or server-side inference.

[Open the live scanner](https://scamshield-theta-five.vercel.app/)

## What the scanner checks

| Input | Processing | Coverage |
| --- | --- | --- |
| Message | TypeScript detection rules and a trained SMS spam classifier | Urgency, service threats, requests for payment or credentials, job-offer fees, offers without an interview, link patterns, and spam-like wording |
| Screenshot | English, Hindi, or Telugu OCR in a Tesseract.js worker and local QR decoding with jsQR | PNG, JPEG, or WebP up to 10 MB. Extracted text is editable. One detected QR code is decoded per image. A web destination is displayed as text and checked with the URL analyzer. |
| URL | Browser URL parser and Public Suffix List lookup via tldts | Registrable domains, shorteners, misleading address components, direct IP addresses, internationalized names, and HTTP |

The result is **High risk**, **Suspicious**, or **Inconclusive**. High-risk findings require enough rule-based evidence. The model can independently raise an inconclusive text scan to suspicious. URL inspection is limited to address structure. Its scope excludes redirects, DNS, page contents, and live reputation. An inconclusive result leaves the request unverified.

## Stack and design

| Layer | Tools |
| --- | --- |
| Web UI | React, TypeScript, HTML, plain CSS, React Icons, locally bundled Noto fonts |
| Build and hosting | Vite, npm, Node.js 24, Vercel static hosting |
| Detection engine | Pure TypeScript functions, weighted evidence rules, browser URL parsing, tldts |
| OCR | Tesseract.js Web Worker with WebAssembly and bundled English trained data |
| Classifier | Multinomial Naive Bayes, trained with a Node.js script and exported as JSON weights |
| Tests | Node's built-in test runner, TypeScript type checks, and Playwright-driven Microsoft Edge smoke checks |

The UI handles input and renders a common report shape. Detection runs in pure functions that can be tested independently of React. OCR is loaded on demand, runs in a worker, and releases the worker after recognition. The model shares its tokenizer and score calculation with the training script, so the feature pipeline stays consistent across training and browser inference.

Choose the screenshot text language and the result language separately. Hindi and Telugu text checks use localized rules. The trained classifier was evaluated on the English SMS corpus and is skipped when Devanagari or Telugu script is present. Translated results include findings, risk levels, and next steps. Matched phrases are quoted as entered.

The build copies OCR assets into the deployment. Screenshots and extracted text stay in memory. The app never visits the URLs users submit.

## Dataset and evaluation

The classifier was trained on the [UCI SMS Spam Collection](https://doi.org/10.24432/C5CC84), published by Tiago Almeida and JosÃ© GÃ³mez Hidalgo in 2011 under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The source contains ordinary and spam SMS examples. This repository includes derived model weights and a training script. The original messages remain with the dataset publisher.

Preparation lowercases text, replaces numbers and explicit URLs with tokens, and deduplicates messages by normalized word set. A deterministic hash split yielded **3,565 training**, **740 validation**, and **769 holdout** messages. The validation split sets the decision threshold using a precision target of at least 95%. The holdout split is reserved for reporting.

| Classifier metric | Holdout result |
| --- | ---: |
| Accuracy | 97.8% (752 / 769) |
| Spam precision | 97.7% (84 / 86) |
| Spam recall | 84.8% (84 / 99) |
| False positives | 2 of 670 ordinary SMS |
| False negatives | 15 of 99 spam SMS |

These figures evaluate the standalone classifier on this historical corpus. They provide no measured accuracy for modern fraud, WhatsApp, email, multilingual inputs, OCR, or the combined scanner. Precision and recall are included because ordinary SMS outnumber spam in the holdout.

To reproduce the evaluation, download and unzip the collection from [UCI](https://archive.ics.uci.edu/dataset/228/sms+spam+collection), then run:

```sh
node scripts/train-spam.mjs /path/to/SMSSpamCollection
```

The script regenerates the checked-in model and prints the split sizes and confusion matrix.

## Development

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

The unit suite covers risk scoring, an ordinary appointment message, misleading domains, credential redaction, multilingual job-offer detection and result copy, and model-only spam detection. Browser checks against the local Vite preview and live Vercel deployment in Microsoft Edge exercise text and URL scans, OCR in all three supported languages and QR decoding from generated screenshots, mobile layout, and the absence of third-party requests during scans. Production assets are built with type checking enabled.

## Deployment

Import this repository into Vercel as a Vite project. The [deployment configuration](vercel.json) builds with npm, publishes the dist directory, and sets browser security headers. After Git integration is enabled, the production branch is main. The project is designed for the personal, non-commercial Vercel Hobby tier.
