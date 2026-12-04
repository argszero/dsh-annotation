/**
 * 把一份 PDF 变成能画框的页面。
 *
 * 解析跑在自己的 Worker 里，主线程只做画布与命中判定。Worker 起不来时直接报错，
 * 不回落到主线程：主线程解析一份大文档会把整个界面卡住，那比读不出来更糟。
 *
 * 每一页都按同一套坐标记：位置换成页宽页高的百分比，于是放大、缩小、换机器之后，
 * 同一个框仍指着同一块。
 */
import { Util, getDocument, PDFWorker } from 'pdfjs-dist'
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import { createPdfBinaryDataFactory, loadWorkerSource } from './assets.ts'
import type { PageObject } from './objects.ts'
import { rectOfBox } from '../region.ts'

/** Worker 准备好之后回的一句话，用来确认它真的起来了。 */
const WORKER_READY = 'dsh-annotation-pdf-worker-ready'

/** 画一页时最多分配多少像素，超出的部分降采样而不是把画布撑爆。 */
const MAX_PIXELS = 16_777_216

/** PDF 这一页在屏幕上的大小，单位为 CSS 像素。 */
export interface PdfPageSize {
  readonly width: number
  readonly height: number
}

/** 这份文档用得上的两件事：一共几页，以及取某一页。 */
export type PdfDocument = Pick<PDFDocumentProxy, 'numPages' | 'getPage'>

/** 一次打开，加上它的收尾。 */
export interface PdfSession {
  readonly document: Promise<PdfDocument>
  /**
   * 取消加载与渲染，销毁文档，放掉 Worker。
   * @returns 收尾完成的信号；收尾本身失败已经记下来，不往外抛。
   */
  dispose(): Promise<void>
}

/** Worker 起不来、或者中途坏了。界面据这个类型说「这份 PDF 打不开」。 */
export class PdfWorkerFailure extends Error {
  /** 与文档解析失败区分开：这里坏的是 Worker，不是文件。 */
  readonly kind = 'worker'

  /**
   * @param cause - 原生的错误事件，留着排查用。
   */
  constructor(cause: Event) {
    super(undefined, { cause })
    this.name = 'PdfWorkerFailure'
  }
}

/**
 * 打开一份 PDF。
 *
 * Worker 的源码在构建时打进同一个产物，这里包成一个 Blob 地址交给 `Worker`；
 * 等到它回话之后，才把端口交给 PDF.js。中途任何一步失败都会把已经造出来的东西
 * 收干净再抛。
 * @param data - 整份文件的字节；Worker 拿到的是副本。
 * @param signal - 这份文档的生命周期。
 * @param reportFailure - 文档打开之后 Worker 才坏时，用这个报出去。
 * @returns 待定的文档与幂等的收尾。
 */
export function openPdf(
  data: Uint8Array<ArrayBuffer>,
  signal: AbortSignal,
  reportFailure: (error: PdfWorkerFailure) => void,
): PdfSession {
  const lifetime = new AbortController()
  const stopped = AbortSignal.any([signal, lifetime.signal])
  const failed = Promise.withResolvers<never>()
  // Worker 坏掉之后 `loading.destroy()` 可能永远不回来；收尾要跟这个赛跑，
  // 否则关掉一份坏掉的 PDF 会一直挂着。
  const broken = Promise.withResolvers<undefined>()
  let url: string | undefined
  let worker: Worker | undefined
  let bridge: PDFWorker | undefined
  let loading: ReturnType<typeof getDocument> | undefined
  let closing: Promise<void> | undefined

  const workerFailed = (event: Event): void => {
    const error = new PdfWorkerFailure(event)
    failed.reject(error)
    broken.resolve(undefined)
    try {
      if (!stopped.aborted) reportFailure(error)
    } catch (thrown) {
      console.error('[annotation] pdf failure callback threw', thrown)
    } finally {
      void dispose()
    }
  }

  const aborted = (): void => {
    failed.reject(stopped.reason)
    void dispose()
  }
  stopped.addEventListener('abort', aborted, { once: true })

  const dispose = (): Promise<void> => {
    closing ??= Promise.resolve().then(async () => {
      try {
        if (loading !== undefined) await Promise.race([loading.destroy(), broken.promise])
      } catch (error) {
        console.error('[annotation] pdf teardown failed', error)
      } finally {
        stopped.removeEventListener('abort', aborted)
        bridge?.destroy()
        worker?.removeEventListener('error', workerFailed)
        worker?.removeEventListener('messageerror', workerFailed)
        worker?.terminate()
        if (url !== undefined) URL.revokeObjectURL(url)
      }
    })
    lifetime.abort()
    return closing
  }

  const initialize = async (): Promise<PdfDocument> => {
    stopped.throwIfAborted()
    const source = await loadWorkerSource()
    stopped.throwIfAborted()
    url = URL.createObjectURL(new Blob([
      source,
      `\nself.postMessage({type:${JSON.stringify(WORKER_READY)}});\n`,
    ], { type: 'text/javascript' }))
    worker = new Worker(url, { type: 'module', name: 'dsh-annotation-pdf' })
    worker.addEventListener('error', workerFailed)
    worker.addEventListener('messageerror', workerFailed)
    const started = Promise.withResolvers<undefined>()
    const ready = (event: MessageEvent<unknown>): void => {
      const payload = event.data
      if (typeof payload !== 'object' || payload === null) return
      if (!('type' in payload) || payload.type !== WORKER_READY) return
      started.resolve(undefined)
    }
    worker.addEventListener('message', ready)
    const port = worker
    try {
      await Promise.race([started.promise, failed.promise])
    } finally {
      port.removeEventListener('message', ready)
    }
    stopped.throwIfAborted()
    bridge = PDFWorker.create({ port })
    loading = getDocument({
      data: data.slice(),
      worker: bridge,
      BinaryDataFactory: createPdfBinaryDataFactory(),
      cMapPacked: true,
      useWorkerFetch: false,
      enableXfa: false,
      stopAtErrors: true,
    })
    return loading.promise
  }

  const document = Promise.race([initialize(), failed.promise]).catch(async (error: unknown) => {
    await dispose()
    throw error
  })
  return { document, dispose }
}

/**
 * 把一页画进一块专属画布。
 * @param document - 打开好的文档。
 * @param pageNumber - 第几页，从 1 开始。
 * @param canvas - 这一页独占的画布。
 * @param signal - 这一次渲染的生命周期。
 * @param pixelRatio - 设备像素比，乘上缩放。
 * @returns 画完之后这一页显示多大，单位为 CSS 像素。
 */
export async function renderPdfPage(
  document: PdfDocument,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  pixelRatio: number,
): Promise<PdfPageSize> {
  signal.throwIfAborted()
  const page: PDFPageProxy = await document.getPage(pageNumber)
  try {
    signal.throwIfAborted()
    const viewport = page.getViewport({ scale: 96 / 72 })
    // 降采样只改画的像素数，不改这一页显示多大。
    const ratio = Math.min(pixelRatio, Math.sqrt(MAX_PIXELS / (viewport.width * viewport.height)))
    canvas.width = Math.max(1, Math.floor(viewport.width * ratio))
    canvas.height = Math.max(1, Math.floor(viewport.height * ratio))
    canvas.style.width = `${viewport.width}px`
    canvas.style.height = `${viewport.height}px`
    const task = page.render({
      canvas,
      viewport,
      transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
    })
    let cancelled = false
    const cancel = (): void => {
      if (cancelled) return
      cancelled = true
      task.cancel()
    }
    signal.addEventListener('abort', cancel, { once: true })
    try {
      await task.promise
      signal.throwIfAborted()
      return { width: viewport.width, height: viewport.height }
    } catch (error) {
      cancel()
      await task.promise.catch(() => {})
      throw error
    } finally {
      signal.removeEventListener('abort', cancel)
    }
  } finally {
    page.cleanup()
  }
}

/**
 * 取一页的文字层，位置已换成比例。
 *
 * 「框里有什么」全部来自这里：一个框只说出「这一块」，把这一块里的字写进消息，
 * 模型才知道你说的是哪个数、哪句话。
 * @param document - 打开好的文档。
 * @param pageNumber - 第几页，从 1 开始。
 * @returns 页面上每一条文字的位置与内容。
 */
export async function pageObjects(document: PdfDocument, pageNumber: number): Promise<readonly PageObject[]> {
  const page: PDFPageProxy = await document.getPage(pageNumber)
  try {
    // 用 1:1 的页坐标取文字：位置最后换成百分比，与这一页显示多大无关。
    const viewport = page.getViewport({ scale: 1 })
    const content = await page.getTextContent()
    const size = { width: viewport.width, height: viewport.height }
    const kept: PageObject[] = []
    for (const item of content.items) {
      if (!('str' in item) || item.str.trim() === '') continue
      const matrix = Util.transform(viewport.transform, item.transform)
      const height = Math.hypot(matrix[2] as number, matrix[3] as number)
      if (!(height > 0)) continue
      kept.push({
        text: item.str,
        rect: rectOfBox({
          x: matrix[4] as number,
          y: (matrix[5] as number) - height,
          width: Math.abs(item.width),
          height,
        }, size),
      })
    }
    return kept
  } finally {
    page.cleanup()
  }
}
