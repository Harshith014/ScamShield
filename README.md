# ScamShield

ScamShield helps you check a suspicious message, screenshot, or link before you click, reply, pay, or share information. It highlights what triggered the scan result and suggests how to verify the request. Use it for unexpected bills, account alerts, job offers, payment links, and QR codes.

**[Open ScamShield](https://scamshield-theta-five.vercel.app/)**

Scans run in your browser. The site needs no account, paid API, or backend, and it reads submitted URLs without visiting their destinations.

## How to use it

| What you have | What to do | What you'll see |
| --- | --- | --- |
| **SMS, chat, email, or job offer** | Open **Message**, paste the full text including any links, and select **Run scan**. | A risk level, the phrases that triggered warnings, and a suggested next step. Use **Try a sample** to see the flow. |
| **Screenshot or QR code image** | Open **Screenshot**, choose or drop a PNG, JPG, or WebP up to 10 MB, select the **Image text language**, and run the scan. | Editable OCR text and its analysis. If a QR code contains a web address, its destination and URL assessment appear separately. After correcting the extracted text, run the scan again to update the text assessment. |
| **Website address** | Open **URL**, paste the address, and run the scan. | The domain, signs of a misleading address, and guidance for checking the request independently. |

Use **Result language** to read the risk level, explanations, and suggested actions in **English**, **Hindi (हिन्दी)**, or **Telugu (తెలుగు)**. You can switch after a scan. The **Image text language** setting is separate and tells OCR which language to read. Evidence excerpts and URLs stay in their original language or format.

## What the results mean

| Result | What triggered it | How to use it |
| --- | --- | --- |
| **High risk** | A strong warning sign or several signs together, such as a job asking for an upfront fee or a service cutoff threat combined with a payment request. | Pause and verify with the organization through a channel you already trust. |
| **Suspicious** | A warning worth checking, such as a misleading subdomain, or wording that resembles spam SMS. | Review the specific finding and confirm the sender or domain before acting. |
| **Inconclusive** | The scan found no clear warning signs in the available input. | Treat the request as unverified, especially if it asks for money, credentials, or documents. |

For screenshots, text and QR results can have different risk levels. A Wi-Fi or other non-web QR code displays a notice that there is no web address to check.

## Example scans

The inputs below are safe to copy into the scanner. The `.example` addresses are illustrative. Results shown are for the English display language.

| Scan | Example input | Result | Why |
| --- | --- | --- | --- |
| Message | `Your electricity will be disconnected tonight. Pay your pending bill immediately.` | **High risk** | Combines urgency, a threat to cut off service, and a payment request. |
| Hindi message | `नौकरी के लिए रजिस्ट्रेशन फीस दें।` | **High risk** | Flags an upfront job fee and suggests checking the employer's careers page. |
| Telugu screenshot | An image containing `ఉద్యోగం కోసం రిజిస్ట్రేషన్ ఫీజు చెల్లించండి.`, with **తెలుగు** selected for OCR. | **High risk** | OCR reads the text, and the job rules flag the registration fee. |
| Message | `Free entry to our weekly competition. Text WIN to receive your voucher.` | **Suspicious** | The trained SMS classifier flags the wording independently of the rules. |
| Message | `Your appointment is confirmed for 10 AM tomorrow.` | **Inconclusive** | No clear warnings in the text. |
| URL or QR image | `https://billing.example.com.account-check.example/pay`, pasted directly or encoded in a QR code. | **Suspicious** | The registrable domain is `account-check.example`. The leading part resembles another domain. |
| QR image | A Wi-Fi setup code. | **No web address** | The QR code decodes successfully and has no web destination to assess. |

## How it works

1. **Message analysis.** Weighted TypeScript rules look for warning signs such as payment pressure, threats to suspend a service, requests for credentials, upfront job fees, and offers without an interview. A small Naive Bayes classifier adds a spam signal for English SMS-like text. Hindi and Telugu text use localized rules. The English classifier is skipped when Devanagari or Telugu script is present.
2. **Screenshot analysis.** Tesseract.js reads text in a Web Worker using OCR assets served with the site. The text goes through the message scanner. jsQR reads one detected QR code per image. A web destination appears as plain text and goes through the URL scanner.
3. **URL analysis.** The browser's URL parser and tldts identify the host and registrable domain. The scanner looks for shorteners, misleading subdomains and address components, direct IP addresses, internationalized domains, and unencrypted HTTP.
4. **Localized reports.** React renders the findings, risk level, and guidance using bundled English, Hindi, and Telugu translations.

The site processes input locally. OCR quality depends on image clarity and the selected language. URL analysis is limited to the address itself, so it does not resolve redirects, inspect page contents, query DNS, or check live reputation.

## Technology

| Layer | Tools |
| --- | --- |
| Interface | React, TypeScript, HTML, CSS, React Icons, and self-hosted Noto fonts |
| Analysis | TypeScript evidence rules, a multinomial Naive Bayes classifier, browser URL parsing, and tldts |
| Image processing | Tesseract.js, WebAssembly, and Web Workers for OCR. jsQR and Canvas for QR decoding. |
| Build and hosting | Node.js 24, npm, Vite, and Vercel static hosting |
| Verification | Node test runner, TypeScript checks, and Playwright smoke tests in Microsoft Edge |

## Dataset and evaluation

The English spam classifier was trained on the [UCI SMS Spam Collection](https://doi.org/10.24432/C5CC84) by Tiago Almeida and José María Gómez Hidalgo (2011), available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The repository includes derived model weights and the training script. The source messages remain with UCI.

Training lowercases and tokenizes messages, normalizes numbers and explicit URLs, and deduplicates messages by normalized word set before a deterministic split. There were **3,565 training**, **740 validation**, and **769 holdout** messages. The validation set selected the threshold using a spam precision target of at least 95%.

| Standalone classifier metric | Holdout result |
| --- | ---: |
| Accuracy | 97.8% (752 / 769) |
| Spam precision | 97.7% (84 / 86) |
| Spam recall | 84.8% (84 / 99) |
| False positives | 2 of 670 ordinary SMS |
| False negatives | 15 of 99 spam SMS |

These measurements describe spam detection on the historical SMS holdout. Accuracy for modern fraud, email, WhatsApp, multilingual scans, OCR, and the combined scanner has yet to be measured.

To regenerate the weights and metrics, download and extract the [UCI dataset](https://archive.ics.uci.edu/dataset/228/sms+spam+collection), then run:

```sh
node scripts/train-spam.mjs /path/to/SMSSpamCollection
```

## Develop and verify

Use Node.js 24 and npm.

```sh
npm ci
npm run dev      # Start Vite
npm test         # Run the detector and localization tests
npm run build    # Type-check and build into dist/
npm run preview  # Serve the production build locally
```

The automated suite covers benign and high-risk messages, model-only flags, fake job offers in all three languages, translated results, misleading domains, URL credential redaction, and non-web QR payloads. Browser tests against the Vite preview and live Vercel deployment covered message scans, generated screenshot OCR in all three languages, URL and QR scans, mobile layout, and zero third-party requests during the tested flows.

Vercel deploys the `main` branch. [vercel.json](vercel.json) configures the Vite build, static output directory, and response headers. No environment variables are required.
