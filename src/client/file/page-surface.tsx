/**
 * 有页的那张视图：PDF 与转过来的 Office 文档共用。
 *
 * 一页一页地画：滚动到哪一页就画哪一页，翻到后面才付后面的代价。框画在页上，
 * 按页宽页高的比例记；框里有什么取自这一页的文字层——这就是「框里有什么」比
 * 像素有用的地方。
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Annotation } from '../model.ts'
import { objectsInside } from './objects.ts'
import { openPdf, pageObjects, PdfWorkerFailure, renderPdfPage, type PdfDocument } from './pdf.ts'
import { boxIsUsable, percentRectOf, type SurfaceProps } from './surface.ts'

/** 有页的表面多要的一样：整份 PDF 的字节。 */
export interface PageSurfaceProps extends SurfaceProps {
  readonly data: Uint8Array<ArrayBuffer>
}

/** 打开到哪一步了。 */
type Opened =
  | { readonly kind: 'opening' }
  | { readonly kind: 'failed'; readonly worker: boolean }
  | { readonly kind: 'ready'; readonly document: PdfDocument }

/**
 * 画出一份有页的文档。
 * @param props - 字节、已记下的批注、以及框画完之后怎么办。
 * @returns 一列页，或打不开的那一行字。
 */
export function PageSurface({ t, path, marks, capture, scrollportRef, focus, data }: PageSurfaceProps): ReactNode {
  const body = useRef<HTMLDivElement | null>(null)
  const [opened, setOpened] = useState<Opened>({ kind: 'opening' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const lifetime = new AbortController()
    setOpened({ kind: 'opening' })
    const session = openPdf(data, lifetime.signal, (error) => {
      if (!lifetime.signal.aborted) setOpened({ kind: 'failed', worker: error instanceof PdfWorkerFailure })
    })
    void session.document.then(
      document => { if (!lifetime.signal.aborted) setOpened({ kind: 'ready', document }) },
      (error: unknown) => {
        if (!lifetime.signal.aborted) setOpened({ kind: 'failed', worker: error instanceof PdfWorkerFailure })
      },
    )
    return () => {
      lifetime.abort()
      void session.dispose()
    }
  }, [data, attempt])

  const page = focus?.kind === 'page' ? focus.page : undefined
  useEffect(() => {
    if (page === undefined) return
    body.current?.querySelector(`[data-annotation-page="${page}"]`)?.scrollIntoView({ block: 'start' })
  }, [focus?.token])

  if (opened.kind === 'opening') return <div className="dsh-annotation-hint">{t('preview.loading')}</div>
  if (opened.kind === 'failed') {
    return <div className="dsh-annotation-file__failure" role="alert">
      <p>{opened.worker ? t('file.workerFailed') : t('preview.failed')}</p>
      <button type="button" onClick={() => { setAttempt(value => value + 1) }}>{t('file.retry')}</button>
    </div>
  }
  return <div className="dsh-annotation-pages" ref={(element) => {
    body.current = element
    scrollportRef(element)
  }}>
    {Array.from({ length: opened.document.numPages }, (_, index) => (
      <PdfPageView key={index} document={opened.document} page={index + 1} path={path} marks={marks}
        capture={capture} t={t} />
    ))}
  </div>
}

/** 一页：画布、盖在上面的框、以及这一页的文字层。 */
function PdfPageView({ document, page, path, marks, capture, t }: {
  readonly document: PdfDocument
  readonly page: number
  readonly path: string
  readonly marks: readonly Annotation[]
  readonly capture: SurfaceProps['capture']
  readonly t: SurfaceProps['t']
}): ReactNode {
  const frame = useRef<HTMLDivElement | null>(null)
  const canvas = useRef<HTMLCanvasElement | null>(null)
  const [size, setSize] = useState<{ width: number; height: number }>()
  const [drawn, setDrawn] = useState(false)
  const [dragging, setDragging] = useState<{ from: { x: number; y: number }; to: { x: number; y: number } }>()
  const objects = useRef<readonly { readonly text: string; readonly rect: { x: number; y: number; w: number; h: number } }[] | undefined>(undefined)
  const boxes = useMemo(() => marks.flatMap(mark =>
    mark.anchor.kind === 'region' && mark.anchor.page === page ? [mark.anchor.rect] : []), [marks, page])

  // 划到这一页附近才画它：一百页的文档不该一打开就付一百页的代价。
  useEffect(() => {
    const host = frame.current
    const target = canvas.current
    if (host === null || target === null) return
    if (typeof IntersectionObserver === 'undefined') { setDrawn(true); return }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some(entry => entry.isIntersecting)) setDrawn(true)
    }, { rootMargin: '200% 0px' })
    observer.observe(host)
    return () => { observer.disconnect() }
  }, [])

  useEffect(() => {
    const target = canvas.current
    if (!drawn || target === null) return
    const lifetime = new AbortController()
    const ratio = typeof devicePixelRatio === 'number' && devicePixelRatio > 0 ? devicePixelRatio : 1
    void renderPdfPage(document, page, target, lifetime.signal, ratio).then(
      (settled) => { if (!lifetime.signal.aborted) setSize(settled) },
      () => { /* 一页没画出来不算整份坏：别的页照常。 */ },
    )
    if (objects.current === undefined) {
      void pageObjects(document, page).then(
        (found) => { objects.current = found },
        () => { objects.current = [] },
      )
    }
    return () => { lifetime.abort() }
  }, [drawn, document, page])

  useEffect(() => {
    if (dragging === undefined) return
    const release = (): void => { setDragging(undefined) }
    window.addEventListener('pointerup', release)
    return () => { window.removeEventListener('pointerup', release) }
  }, [dragging !== undefined])

  const pointOf = (event: React.PointerEvent): { x: number; y: number } => {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }

  const finish = (element: HTMLElement): void => {
    if (dragging === undefined) return
    const rect = percentRectOf(
      { left: Math.min(dragging.from.x, dragging.to.x), top: Math.min(dragging.from.y, dragging.to.y),
        width: Math.abs(dragging.to.x - dragging.from.x), height: Math.abs(dragging.to.y - dragging.from.y) },
      element.getBoundingClientRect(),
    )
    setDragging(undefined)
    if (!boxIsUsable(rect)) return
    capture({
      anchor: { kind: 'region', path, page, rect, inside: objectsInside(rect, objects.current ?? []) },
      label: `${path} · ${t('file.page', { page })}`,
    })
  }

  return <div className="dsh-annotation-page" data-annotation-page={page} ref={frame}>
    <div className="dsh-annotation-page__sheet" style={size === undefined ? undefined
      : { width: `${size.width}px`, height: `${size.height}px` }}>
      <canvas ref={canvas} className="dsh-annotation-page__canvas" />
      <div className="dsh-annotation-page__surface"
        onPointerDown={(event) => {
          if (event.button !== 0) return
          event.currentTarget.setPointerCapture(event.pointerId)
          const point = pointOf(event)
          setDragging({ from: point, to: point })
        }}
        onPointerMove={(event) => {
          if (dragging === undefined) return
          setDragging({ from: dragging.from, to: pointOf(event) })
        }}
        onPointerUp={(event) => { finish(event.currentTarget as HTMLElement) }}>
        {boxes.map((box, index) => <div key={index} className="dsh-annotation-box"
          style={{ left: `${box.x}%`, top: `${box.y}%`, width: `${box.w}%`, height: `${box.h}%` }} />)}
        {dragging === undefined ? null : <div className="dsh-annotation-box dsh-annotation-box--live" style={{
          left: `${Math.min(dragging.from.x, dragging.to.x)}px`,
          top: `${Math.min(dragging.from.y, dragging.to.y)}px`,
          width: `${Math.abs(dragging.to.x - dragging.from.x)}px`,
          height: `${Math.abs(dragging.to.y - dragging.from.y)}px`,
        }} />}
      </div>
    </div>
    <div className="dsh-annotation-page__number">{t('file.page', { page })}</div>
  </div>
}
