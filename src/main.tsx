import { useRef, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import {
  LuArrowRight as ArrowRight, LuChevronRight as ChevronRight, LuCircleAlert as CircleAlert,
  LuFileImage as FileImage, LuLink2 as Link2, LuMessageSquareText as MessageSquareText,
  LuQrCode, LuScanLine as ScanLine, LuShieldCheck as ShieldCheck, LuCloudUpload as UploadCloud, LuX as X,
} from 'react-icons/lu'
import { analyzeMessage, analyzeUrl, type Report } from './analyze'
import { scanQr, type QrResult } from './qr'
import './style.css'

const modes = [
  { id: 'message', label: 'Message', icon: MessageSquareText },
  { id: 'screenshot', label: 'Screenshot', icon: FileImage },
  { id: 'url', label: 'URL', icon: Link2 },
] as const
type Mode = typeof modes[number]['id']

const details = {
  message: { title: 'Paste the message', description: 'Include any links or payment instructions.', label: 'Suspicious message', example: 'Dear customer, your electricity connection will be disconnected tonight. Pay your pending bill immediately using the link provided.' },
  screenshot: { title: 'Add a screenshot', description: 'Check the text and any QR code in the image.', label: 'Screenshot', example: '' },
  url: { title: 'Paste the website address', description: 'Copy the address directly from the message.', label: 'Website address', example: 'http://billing.example.com.verify-account.example/pay' },
}

function App() {
  const [mode, setMode] = useState<Mode>('message')
  const [message, setMessage] = useState('')
  const [url, setUrl] = useState('')
  const [file, setFile] = useState<File>()
  const [extracted, setExtracted] = useState<string>()
  const [qrResult, setQrResult] = useState<QrResult>()
  const [result, setResult] = useState<Report>()
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const current = details[mode]
  const input = mode === 'url' ? url : mode === 'message' ? message : extracted ?? ''
  const ready = mode === 'screenshot' && extracted === undefined ? Boolean(file) : Boolean(input.trim())

  function resetResult() {
    setResult(undefined)
    setError('')
  }

  function selectFile(next?: File) {
    if (!next || busy) return
    resetResult()
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(next.type) || next.size > 10 * 1024 * 1024) {
      setError('Choose a PNG, JPG or WebP image under 10 MB.')
      return
    }
    setFile(next)
    setQrResult(undefined)
    setExtracted(undefined)
  }

  async function scan(event: FormEvent) {
    event.preventDefault()
    if (busy || !ready) return
    resetResult()
    if (mode === 'screenshot' && extracted === undefined && file) {
      setBusy(true)
      setProgress(0)
      let qr: QrResult | undefined
      try {
        qr = await scanQr(file)
        setQrResult(qr)
      } catch {
        setError('Couldn’t check this image for a QR code.')
      }
      try {
        const { createWorker } = await import('tesseract.js')
        const asset = (name: string) => new URL(`${import.meta.env.BASE_URL}ocr/${name}`, location.origin).href
        const worker = await createWorker('eng', 1, {
          workerPath: asset('worker.min.js'),
          corePath: asset('tesseract-core-lstm.wasm.js'),
          langPath: asset(''),
          workerBlobURL: false,
          logger: update => {
            if (update.status === 'recognizing text') setProgress(Math.round(update.progress * 100))
          },
        })
        try {
          const { data } = await worker.recognize(file)
          const text = data.text.trim().slice(0, 5000)
          setExtracted(text)
          if (text) setResult(analyzeMessage(text))
          else if (!qr) setError('Couldnâ€™t read text from this image. Enter what it says below or choose a clearer screenshot.')
        } finally {
          await worker.terminate()
        }
      } catch {
        setError('Couldnâ€™t read this screenshot. Try a clearer image or paste the message text.')
      } finally {
        setBusy(false)
      }
      return
    }
    try {
      setResult(mode === 'url' ? analyzeUrl(input) : analyzeMessage(input))
    } catch {
      setError('Enter a complete website address, such as example.com.')
    }
  }

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="./"><span className="brand-mark"><ShieldCheck size={22} /></span> Scam<span>Shield</span></a>

        </div>
      </header>
      <main className="shell">
        <section className="hero">

          <h1>Something feel off?</h1>
          <p>Check a message, screenshot or link before you act on it.</p>
        </section>
        <div className="workspace">
          <section className="panel scanner">
            <nav className="modes" aria-label="Scan type">
              {modes.map(({ id, label, icon: Icon }) => (
                <button key={id} type="button" aria-pressed={mode === id} className={mode === id ? 'active' : ''} disabled={busy} onClick={() => { setMode(id); resetResult() }}><Icon size={17} />{label}</button>
              ))}
            </nav>
            <form onSubmit={scan}>
              <h2>{current.title}</h2>
              <p className="description">{current.description}</p>
              {mode === 'screenshot' && <>
                <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={event => { selectFile(event.target.files?.[0]); event.target.value = '' }} />
                {file ? <div className="file-row"><FileImage size={20} /><span>{file.name}</span><button type="button" className="icon-button" disabled={busy} aria-label="Remove screenshot" onClick={() => { setFile(undefined); setQrResult(undefined); setExtracted(undefined); resetResult() }}><X size={18} /></button></div>
                  : <button type="button" className="drop-zone" onClick={() => fileInput.current?.click()} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); selectFile(event.dataTransfer.files[0]) }}><UploadCloud size={26} /><strong>Choose a screenshot or drop it here</strong><small>PNG, JPG or WebP Â· Up to 10 MB Â· English text</small></button>}
              </>}
              {(mode !== 'screenshot' || extracted !== undefined) && (
                <>
                  <label htmlFor="scan-input">{mode === 'screenshot' ? 'Extracted text' : current.label}</label>
                  {mode === 'url' ? <input id="scan-input" type="text" inputMode="url" autoComplete="off" spellCheck={false} maxLength={2000} placeholder="https://example.com" value={url} onChange={event => { setUrl(event.target.value); resetResult() }} />
                    : <textarea id="scan-input" maxLength={5000} placeholder="Paste the message you want to check..." value={input} onChange={event => { (mode === 'message' ? setMessage : setExtracted)(event.target.value); resetResult() }} />}
                </>
              )}
              <div className="form-meta">
                {mode !== 'screenshot' ? <button type="button" className="text-button" onClick={() => { (mode === 'url' ? setUrl : setMessage)(current.example); resetResult() }}>Try a sample <ChevronRight size={14} /></button> : <span />}
                {mode !== 'url' && (mode === 'message' || extracted !== undefined) && <span>{input.length.toLocaleString()} / 5,000</span>}
              </div>
              {error && <p className="error" role="alert">{error}</p>}
              <button className="primary" disabled={!ready || busy}><ScanLine size={19} />{busy ? `Reading screenshotâ€¦ ${progress}%` : 'Run scan'}<ArrowRight size={16} className="button-arrow" /></button>
            </form>

          </section>
          <section className="panel results" aria-live="polite" aria-label="Scan results">
            <div className="results-header"><ShieldCheck size={19} aria-hidden="true" /> Scan results</div>
            {mode === 'screenshot' && qrResult && (
              <div className="result-content qr-result">
                <h3 className="qr-title"><LuQrCode size={18} aria-hidden="true" /> QR code</h3>
                {qrResult.report ? <>
                  <p className="qr-destination"><strong>Destination</strong><code>{qrResult.destination}</code></p>
                  <ScanReport result={qrResult.report} />
                </> : <p className="scope">This code doesn’t contain a web address.</p>}
              </div>
            )}
            {result && <div className="result-content">
              {mode === 'screenshot' && qrResult && <h3>Screenshot text</h3>}
              <ScanReport result={result} />
            </div>}
            {!result && !(mode === 'screenshot' && qrResult) && (
              <div className="empty"><ScanLine size={34} strokeWidth={1.2} aria-hidden="true" /><h3>{busy ? 'Reading your screenshot' : 'No scan yet'}</h3></div>
            )}
          </section>
        </div>
      </main>

    </>
  )
}

function ScanReport({ result }: { result: Report }) {
  return (
    <>
    <div className={`risk ${result.level.toLowerCase().replace(' ', '-')}`}><CircleAlert size={19} />{result.level}</div>
    {result.domain && <p className="domain"><strong>Domain</strong> {result.domain}</p>}
    {result.spamSignal && <p className="model-signal"><strong>Spam classifier signal</strong> The wording resembles examples of spam SMS. Verify the sender independently.</p>}
    {result.findings.length ? <><h3>Warning signs</h3><ul className="findings">{result.findings.map(finding => <li key={finding.title}><CircleAlert size={15} /><div><strong>{finding.title}</strong><p>{finding.evidence}</p></div></li>)}</ul></> : !result.spamSignal && <p className="description">No clear warning signs were found. Verify independently before acting on the request.</p>}
    <h3>Recommended action</h3><p className="action">{result.action}</p>
    {result.domain && <p className="scope">This scan checks the address only.</p>}
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
