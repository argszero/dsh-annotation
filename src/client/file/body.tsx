/**
 * 文件正文：一个文件按它的族落到一张视图上，批注写在同一个队列里。
 *
 * 这个组件替六种族各注册一次，靠注入的 `family` 分岔；正文本身只做三件事：把
 * 内容变成某一族要的形状、把已经记下的批注画回去、以及把新的圈选收进队列。
 *
 * 收进来的批注和聊天里的那批住在同一处（`model.ts` 的 store，按会话分开），所以
 * 输入框旁边那个徽章数的是全部，发出去也只发一条消息。
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Annotation, AnnotationAnchor } from '../model.ts'
import type { Selector, SessionFace, Translate } from '../view.ts'
import { fileNameOf, parseFileAddress } from './address.ts'
import { bytesOf, textDocumentOf } from './content.ts'
import type { DocumentBodyOwner, DocumentContent } from './contract.ts'
import { NoteEditor } from './editor.tsx'
import { delimiterOf, type Family } from './families.ts'
import { ImageSurface } from './image-surface.tsx'
import { focusTargetOf, watchFocus } from './open.ts'
import { PageSurface } from './page-surface.tsx'
import type { Capture, FocusTarget } from './surface.ts'
import { TableSurface } from './table-surface.tsx'
import { TextSurface } from './text-surface.tsx'

/** 一份转换好的 Office 文档：PDF 字节与源文件版本。 */
export interface ConvertedFile {
  readonly data: Uint8Array<ArrayBuffer>
  readonly version: string
}

/** 本插件注册进文档正文的那一份。 */
export interface FileBodyInjected {
  readonly sessionId: string
  readonly family: Family
  readonly t: Translate
  readonly useAnnotations: Selector
  readonly face: SessionFace
  /** Office 族用：把源文件转成 PDF。 */
  readonly convert?: (file: { readonly sessionId: string; readonly path: string }, signal: AbortSignal) => Promise<ConvertedFile>
  /** 宿主交给正文的 tab 信息，用来读导航参数。 */
  readonly useTabInfo: () => { readonly tab: Parameters<typeof focusTargetOf>[0] }
}

/** 文档正文拿到的全部。 */
export type FileBodyProps = DocumentBodyOwner & FileBodyInjected

/**
 * 画出一份文件。
 * @param props - 内容、已记下的批注、以及圈选之后怎么办。
 * @returns 这一族的视图，或打不开时的那一行字。
 */
export function FileBody(props: FileBodyProps): ReactNode {
  const { content, resourceAddress, scrollportRef, sessionId, family, t, useAnnotations, face, convert } = props
  const view = useAnnotations(snapshot => snapshot)
  const location = useMemo(() => parseFileAddress(resourceAddress), [resourceAddress])
  const path = location?.path ?? ''
  const tab = props.useTabInfo().tab
  const [focus, setFocus] = useState<FocusTarget | undefined>(() => focusTargetOf(tab, path))

  useEffect(() => watchFocus(path, (anchor) => {
    if (anchor.kind !== 'region') return
    setFocus({ token: Date.now(), kind: 'page', page: anchor.page })
  }), [path])

  const marks = useMemo(() => view.annotations.filter(item => pathOf(item.anchor) === path), [view, path])
  const draft = view.draft !== undefined && pathOf(view.draft.anchor) === path ? view.draft : undefined
  const capture = (found: Capture): void => { face.start(found.anchor) }

  const onScreen = (() => {
    switch (family) {
      case 'text':
      case 'source': {
        const document = textDocumentOf(content)
        if (document === undefined) return null
        return <TextSurface t={t} path={path} marks={marks} capture={capture} scrollportRef={scrollportRef}
          focus={focus} pages={document.pages} text={document.text} eof={document.eof} />
      }
      case 'table': {
        const document = textDocumentOf(content)
        if (document === undefined) return null
        return <TableSurface t={t} path={path} marks={marks} capture={capture} scrollportRef={scrollportRef}
          text={document.text} delimiter={delimiterOf(path)} />
      }
      case 'image': {
        const data = bytesOf(content)
        if (data === undefined) return <Waiting t={t} />
        return <ImageSource t={t} path={path} marks={marks} capture={capture} scrollportRef={scrollportRef} data={data} />
      }
      case 'pdf': {
        const data = bytesOf(content)
        if (data === undefined) return <Waiting t={t} />
        return <PageSurface t={t} path={path} marks={marks} capture={capture} scrollportRef={scrollportRef}
          focus={focus} data={data} />
      }
      case 'office':
        return <Converted t={t} path={path} marks={marks} capture={capture} scrollportRef={scrollportRef}
          focus={focus} content={content} sessionId={sessionId} convert={convert} />
    }
    return null
  })()

  return <div className="dsh-annotation-file">
    {onScreen ?? <div className="dsh-annotation-hint">{t('preview.loading')}</div>}
    {draft === undefined ? null : <NoteEditor t={t} capture={{ anchor: draft.anchor, label: labelOf(draft.anchor) }}
      commit={(note) => { face.commit(note) }} cancel={() => { face.discard() }} />}
  </div>
}

/** 内容还没到：字节这一类要等宿主读完。 */
function Waiting({ t }: { readonly t: Translate }): ReactNode {
  return <div className="dsh-annotation-hint">{t('preview.loading')}</div>
}

/** 图片：字节先变成一个本地的地址，读者离开时收回那个地址。 */
function ImageSource({ t, path, marks, capture, scrollportRef, data }: {
  readonly t: Translate
  readonly path: string
  readonly marks: readonly Annotation[]
  readonly capture: (found: Capture) => void
  readonly scrollportRef: (element: HTMLElement | null) => void
  readonly data: Uint8Array<ArrayBuffer>
}): ReactNode {
  const [src, setSrc] = useState<string>()
  const url = useRef<string | undefined>(undefined)
  useEffect(() => {
    const next = URL.createObjectURL(new Blob([data.slice()]))
    url.current = next
    setSrc(next)
    return () => {
      URL.revokeObjectURL(next)
      url.current = undefined
    }
  }, [data])
  if (src === undefined) return <Waiting t={t} />
  return <ImageSurface t={t} path={path} marks={marks} capture={capture} scrollportRef={scrollportRef} src={src} />
}

/** Office：正文自己去要一份 PDF，要到了就和 PDF 走同一条路。 */
function Converted({ t, path, marks, capture, scrollportRef, focus, content, sessionId, convert }: {
  readonly t: Translate
  readonly path: string
  readonly marks: readonly Annotation[]
  readonly capture: (found: Capture) => void
  readonly scrollportRef: (element: HTMLElement | null) => void
  readonly focus: FocusTarget | undefined
  readonly content: DocumentContent
  readonly sessionId: string
  readonly convert?: FileBodyInjected['convert']
}): ReactNode {
  const [ready, setReady] = useState<ConvertedFile>()
  const [failure, setFailure] = useState<string>()
  const request = content.kind === 'renderer' ? content : undefined
  const revision = request?.revision

  useEffect(() => {
    if (request === undefined) return
    if (convert === undefined) {
      setFailure(t('file.noConverter'))
      request.failed()
      return
    }
    const lifetime = new AbortController()
    setReady(undefined)
    setFailure(undefined)
    void convert({ sessionId, path }, lifetime.signal).then(
      (value) => {
        if (lifetime.signal.aborted) return
        setReady(value)
        request.loaded(value.version)
      },
      (error: unknown) => {
        if (lifetime.signal.aborted) return
        setFailure(error instanceof Error && error.message !== '' ? error.message : t('preview.failed'))
        request.failed()
      },
    )
    return () => { lifetime.abort() }
  }, [revision, path, sessionId, convert !== undefined])

  if (failure !== undefined) {
    return <div className="dsh-annotation-file__failure" role="alert">
      <p>{failure}</p>
      {request === undefined ? null : <button type="button" onClick={request.reload}>{t('file.retry')}</button>}
    </div>
  }
  if (ready === undefined) return <Waiting t={t} />
  return <PageSurface t={t} path={path} marks={marks} capture={capture} scrollportRef={scrollportRef}
    focus={focus} data={ready.data} />
}

/** 一条批注指向哪个文件；聊天里的引用不属于任何文件，返回空串。 */
function pathOf(anchor: AnnotationAnchor): string {
  return anchor.kind === 'quote' ? '' : anchor.path
}

/** 卡片上给读者看的那一句：圈住的是哪儿。 */
function labelOf(anchor: AnnotationAnchor): string {
  if (anchor.kind === 'lines') return `${fileNameOf(anchor.path)}:${anchor.start}-${anchor.end}`
  if (anchor.kind === 'region') {
    return `${fileNameOf(anchor.path)} · ${anchor.page}${anchor.cells === undefined ? '' : ` · ${anchor.cells}`}`
  }
  return anchor.text.slice(0, 80)
}
