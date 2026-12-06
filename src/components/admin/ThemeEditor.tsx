'use client'

import { useRef, useState, useTransition } from 'react'
import { BrandSection, type FinalizeBrand } from './BrandSection'
import { PreviewFrame, type PreviewFrameHandle } from './PreviewFrame'
import type { SaveThemeResult } from '@/app/admin/(panel)/tema/actions'
import { CORTE_PRESET } from '@/theme/presets'
import { MIN_TEXT_CONTRAST, contrastRatio } from '@/theme/contrast'
import { SCENE_NAMES, type FontPairId, type MotionIntensity, type SceneName, type SceneTokens, type ThemeTokens } from '@/theme/types'

const PRESETS: { id: string; label: string; tokens: ThemeTokens }[] = [{ id: 'corte', label: 'Corte', tokens: CORTE_PRESET }]
const SCENE_LABEL: Record<SceneName, string> = { grafito: 'Grafito (oscuro)', papel: 'Papel (claro)' }
const COLORS = [
  ['bg', 'Fondo'],
  ['surface', 'Superficie'],
  ['text', 'Texto'],
  ['muted', 'Texto atenuado'],
  ['accent', 'Acento'],
  ['line', 'Borde'],
] as const
const PAIRS: { id: FontPairId; label: string }[] = [
  { id: 'thunder', label: 'Thunder + Archivo' },
  { id: 'corte', label: 'Corte (Anton + Inter Tight)' },
  { id: 'clasico', label: 'Clásico (Fraunces)' },
]
const SPACINGS = [
  ['compact', 'Compacto'],
  ['normal', 'Normal'],
  ['airy', 'Amplio'],
] as const
const MOTIONS: [MotionIntensity, string][] = [
  ['none', 'Ninguna'],
  ['subtle', 'Sutil'],
  ['normal', 'Normal'],
  ['expressive', 'Expresiva'],
]
const HEX = /^#[0-9a-fA-F]{6}$/

const label = 'font-mono text-[0.6875rem] uppercase tracking-widest text-muted'
const field = 'border-b border-line bg-transparent py-2 outline-none focus-visible:border-accent'
const button =
  'inline-flex min-h-11 items-center border px-4 font-mono text-xs uppercase tracking-widest transition-colors disabled:cursor-not-allowed disabled:opacity-60'

type Props = { initial: ThemeTokens; onSave: (tokens: ThemeTokens) => Promise<SaveThemeResult>; onFinalizeBrand?: FinalizeBrand; previewPath?: string }

function ColorField({ id, text, value, onChange }: { id: string; text: string; value: string; onChange: (v: string) => void }) {
  const [draft, setDraft] = useState(value)
  const [last, setLast] = useState(value)
  if (value !== last) {
    setLast(value)
    setDraft(value)
  }
  return (
    <div className="grid gap-1">
      <label htmlFor={`${id}-hex`} className={label}>
        {text}
      </label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${text} (selector)`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-11 w-11 shrink-0 cursor-pointer border border-line bg-transparent p-0"
        />
        <input
          id={`${id}-hex`}
          type="text"
          value={draft}
          maxLength={7}
          spellCheck={false}
          aria-invalid={!HEX.test(draft)}
          onChange={(e) => {
            setDraft(e.target.value)
            if (HEX.test(e.target.value)) onChange(e.target.value.toLowerCase())
          }}
          className={`${field} w-28 font-mono text-sm`}
        />
      </div>
    </div>
  )
}

export function ThemeEditor({ initial, onSave, onFinalizeBrand, previewPath = '/' }: Props) {
  const [tokens, setTokens] = useState<ThemeTokens>(initial)
  const [message, setMessage] = useState('')
  const [busy, start] = useTransition()
  const frame = useRef<PreviewFrameHandle>(null)

  function update(next: ThemeTokens) {
    setTokens(next)
    frame.current?.postTheme(next) // en vivo: el iframe aplica los tokens sin guardar
  }
  const setScene = (scene: SceneName, key: keyof SceneTokens, value: string) =>
    update({ ...tokens, scenes: { ...tokens.scenes, [scene]: { ...tokens.scenes[scene], [key]: value } } })

  function save() {
    setMessage('')
    start(async () => {
      try {
        const r = await onSave(tokens)
        setMessage(r.ok ? 'Borrador guardado.' : r.error)
      } catch {
        setMessage('No se pudo guardar el borrador. Inténtalo de nuevo.')
      }
    })
  }

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] [&>*]:min-w-0">
      <div className="grid content-start gap-8">
        <fieldset className="grid gap-2">
          <legend className={label}>Preset</legend>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button key={p.id} type="button" onClick={() => update({ ...p.tokens, brand: tokens.brand })} className={`${button} border-line hover:border-accent hover:text-accent`}>
                {p.label}
              </button>
            ))}
          </div>
        </fieldset>

        {SCENE_NAMES.map((scene) => {
          const s = tokens.scenes[scene]
          const ratio = contrastRatio(s.text, s.bg)
          return (
            <fieldset key={scene} className="grid gap-4 border border-line p-4">
              <legend className="px-2 text-lg font-semibold">{SCENE_LABEL[scene]}</legend>
              <div className="grid grid-cols-2 gap-4">
                {COLORS.map(([key, text]) => (
                  <ColorField key={key} id={`${scene}-${key}`} text={`${text} ${scene}`} value={s[key]} onChange={(v) => setScene(scene, key, v)} />
                ))}
              </div>
              {/* Región viva siempre montada (sr-only mientras no hay aviso): así el aviso se anuncia al aparecer. */}
              <p role="status" className={ratio < MIN_TEXT_CONTRAST ? 'font-mono text-sm text-accent' : 'sr-only'}>
                {ratio < MIN_TEXT_CONTRAST &&
                  `Contraste bajo en ${SCENE_LABEL[scene]}: el texto sobre el fondo es ${ratio.toFixed(1)}:1 (mínimo recomendado ${MIN_TEXT_CONTRAST}:1).`}
              </p>
            </fieldset>
          )
        })}

        <fieldset className="grid gap-4">
          <legend className={label}>Tipografía</legend>
          <label className="grid gap-1">
            <span className={label}>Par tipográfico</span>
            <select value={tokens.typography.pair} onChange={(e) => update({ ...tokens, typography: { ...tokens.typography, pair: e.target.value as FontPairId } })} className={`${field} min-h-11`}>
              {PAIRS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            <span className={label}>Tamaño base ({tokens.typography.baseSize}px)</span>
            <input type="range" min={14} max={22} step={1} value={tokens.typography.baseSize} onChange={(e) => update({ ...tokens, typography: { ...tokens.typography, baseSize: Number(e.target.value) } })} />
          </label>
        </fieldset>

        <fieldset className="grid gap-4">
          <legend className={label}>Forma</legend>
          <label className="grid gap-1">
            <span className={label}>Radio ({tokens.shape.radius}px)</span>
            <input type="range" min={0} max={32} step={1} value={tokens.shape.radius} onChange={(e) => update({ ...tokens, shape: { ...tokens.shape, radius: Number(e.target.value) } })} />
          </label>
          <label className="grid gap-1">
            <span className={label}>Escala de espaciado</span>
            <select value={tokens.shape.spacing} onChange={(e) => update({ ...tokens, shape: { ...tokens.shape, spacing: e.target.value as ThemeTokens['shape']['spacing'] } })} className={`${field} min-h-11`}>
              {SPACINGS.map(([id, text]) => (
                <option key={id} value={id}>
                  {text}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            <span className={label}>Ancho máximo ({tokens.shape.maxWidth}px)</span>
            <input type="range" min={960} max={2400} step={20} value={tokens.shape.maxWidth} onChange={(e) => update({ ...tokens, shape: { ...tokens.shape, maxWidth: Number(e.target.value) } })} />
          </label>
        </fieldset>

        <label className="grid gap-1">
          <span className={label}>Intensidad de movimiento</span>
          <select value={tokens.motion.intensity} onChange={(e) => update({ ...tokens, motion: { intensity: e.target.value as MotionIntensity } })} className={`${field} min-h-11`}>
            {MOTIONS.map(([id, text]) => (
              <option key={id} value={id}>
                {text}
              </option>
            ))}
          </select>
        </label>

        <BrandSection brand={tokens.brand} onChange={(brand) => update({ ...tokens, brand })} onFinalize={onFinalizeBrand} />

        <div className="flex flex-wrap items-center gap-4">
          <button type="button" disabled={busy} onClick={save} className={`${button} border-text bg-text text-bg hover:border-accent hover:bg-accent`}>
            {busy ? 'Guardando…' : 'Guardar borrador'}
          </button>
          <p role="status" className="min-h-5 font-mono text-sm">
            {message}
          </p>
        </div>
      </div>

      <div className="grid content-start gap-2">
        <span className={label}>Vista previa</span>
        <PreviewFrame ref={frame} path={previewPath} onLoad={() => frame.current?.postTheme(tokens)} />
      </div>
    </div>
  )
}
