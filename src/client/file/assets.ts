/**
 * PDF.js 的 Worker 与它要的那几样二进制资源。
 *
 * 浏览器的这个插件没有模块 URL 可用：产物是一段 `window.__ModuleLoader__.load` 的
 * 闭包，所以 Worker 的源码和字符映射表、标准字体、图像解码器都在构建时打进同一个
 * 文件，运行时不联网取任何东西。
 *
 * 三样资源都要：少一样，PDF.js 就会去取网络，取不到就报错。中文扫描件缺字符映射、
 * 老式字体缺标准字体、JPEG2000 扫描页缺图像解码器，各自坏在不同地方。
 *
 * 打包时统统压一遍再转成 base64：原样内联是三点九兆，压完是二点四兆，而解压发生在
 * 真正打开一份 PDF 的时候，翻聊天记录时一分钱不花。
 */
import type { PdfAssetKind } from './pdf-assets.ts'

export type { PdfAssetKind }

/** 每种资源里，文件名对应的 gzip 后的 base64 内容。 */
export type PdfAssetMap = Readonly<Record<PdfAssetKind, Readonly<Record<string, string>>>>

/** 构建期塞进来的一整包：Worker 源码，以及三类资源。 */
export interface PdfBundle extends PdfAssetMap {
  /** `pdf.worker.min.mjs` 的源码，同样压过一遍。 */
  readonly worker: string
}

declare global {
  /** 构建时塞进来的资源包，见 `tsdown.config.ts`。 */
  const __DSH_PDFJS_ASSETS__: PdfBundle
}

/** PDF.js 的 `BinaryDataFactory` 只要求这一个方法。 */
export interface PdfBinaryDataFactory {
  /**
   * 交出一份资源。
   * @param request - 资源种类与确切文件名。
   * @returns 独立的字节，可以转移给 Worker。
   */
  fetch(request: { readonly kind: PdfAssetKind; readonly filename: string }): Promise<Uint8Array>
}

/**
 * 把一段 gzip 后的 base64 解回字节。
 * @param encoded - 构建期写进去的那段 base64。
 * @returns 解压后的字节。
 * @throws 浏览器不支持 `DecompressionStream` 时抛；此时 PDF 打不开，别的都照常。
 */
async function inflate(encoded: string): Promise<Uint8Array> {
  const binary = atob(encoded)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index)
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser has no DecompressionStream, so the bundled PDF reader cannot start.')
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/**
 * 构建期那一整包，只在这里读一次。
 *
 * 不写在默认参数里，是因为构建期替换是逐处进行的：写在两处默认参数里，那两点四兆
 * 会被原样抄两遍。
 */
const BUNDLE: PdfBundle = __DSH_PDFJS_ASSETS__

/** Worker 源码只解一次，之后每份 PDF 共用同一段文本。 */
let workerText: Promise<string> | undefined

/**
 * 取 PDF.js 的 Worker 源码。
 * @param bundle - 构建期的资源包，测试里可换。
 * @returns 可以直接交给 `new Worker` 的 JavaScript 源文本。
 */
export function loadWorkerSource(bundle: PdfBundle = BUNDLE): Promise<string> {
  workerText ??= inflate(bundle.worker).then(bytes => new TextDecoder().decode(bytes))
  return workerText
}

/**
 * 造出要交给 `getDocument` 的资源工厂。
 * @param bundle - 构建期的资源包，只在真正要这份文件时才解压。
 * @returns 可以当作 `BinaryDataFactory` 传进去的类。
 */
export function createPdfBinaryDataFactory(
  bundle: PdfBundle = BUNDLE,
): new () => PdfBinaryDataFactory {
  const cache = new Map<string, Promise<Uint8Array>>()
  return class implements PdfBinaryDataFactory {
    fetch({ kind, filename }: { readonly kind: PdfAssetKind; readonly filename: string }): Promise<Uint8Array> {
      const key = `${kind}/${filename}`
      const cached = cache.get(key)
      if (cached !== undefined) return cached
      const pending = Promise.resolve().then(async () => {
        const files = bundle[kind]
        const data = Object.hasOwn(files, filename) ? files[filename] : undefined
        if (data === undefined) throw new Error(`PDF.js asset is not bundled: ${kind}/${filename}`)
        return inflate(data)
      })
      cache.set(key, pending)
      return pending
    }
  }
}
