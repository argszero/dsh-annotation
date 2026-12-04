/**
 * PDF.js 按名索要的三类资源。
 *
 * 单独放一处，因为 `assets.ts` 要在构建时被 `tsdown.config.ts` 读一遍那些目录，
 * 而构建配置是 Node 侧跑的，不该顺手把浏览器那半边也拉进来。
 */

/** PDF.js 6 的 `BinaryDataFactory` 会要这三种资源。 */
export type PdfAssetKind = 'cMapUrl' | 'standardFontDataUrl' | 'wasmUrl'
